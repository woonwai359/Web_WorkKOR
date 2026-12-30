import { consumeOtp, get, issueOtp, put } from "./cache.ts";
import { fromNow, HOUR, isFuture, MINUTE, now, SECOND } from "./clock.ts";
import { isDuplicate, one, query, run, transaction, type Row } from "./db.ts";
import { fail, json, type AuthContext } from "./http.ts";
import { APPROVAL_MINUTES, createAlert, EMAIL_LOCK_MESSAGE, finishBooking, isWaiting, NEED_EMAIL_MESSAGE, raiseAlert, record, resolveAlerts, WAITING_MESSAGE } from "./lockers.ts";
import { requireMail, sendMail } from "./mail.ts";
import { check, faceMatches, hash } from "./secret.ts";
import { approve, expireStages, RESERVE_MINUTES, setStage } from "./stage.ts";
import * as v from "./validate.ts";

const OK = { ok: true };
const MAX_HOURS = 24;
/** เจ้าของผิดครบเท่านี้ ต้องยืนยันทางอีเมล และกรอกรหัสอีเมลผิดครบเท่านี้ ต้องให้ผู้ดูแลเปิด */
export const OWNER_ATTEMPTS = 5;
/** คนมารับแทนผิดครบเท่านี้ ล็อกชั่วคราว */
const OTHER_ATTEMPTS = 3;
const LOCK_MINUTES = 5;
const CODE_MINUTES = 15;
/** ล็อกจนกว่าผู้ดูแลจะเปิด */
const UNTIL_ADMIN = new Date("9999-12-31T00:00:00Z");
const DAY = 24 * HOUR;
const HOLD_SECONDS = 60;

export const adminOnly = (booking: Row) => booking.locked_until !== null && booking.locked_until >= UNTIL_ADMIN;

export async function show({ user }: AuthContext) {
  await expireStages();
  const booking = await one(
    "SELECT b.*, l.number, l.door_closed, l.weight_grams, l.seen_at, p.name AS location FROM bookings b JOIN lockers l ON l.id = b.locker_id JOIN locations p ON p.id = l.location_id WHERE b.active_user_id = ?",
    [user.id],
  );
  // ค่าน้ำหนักระหว่างฝากของการจองล่าสุด (ใช้ทำใบเสร็จน้ำหนัก)
  const last = booking ?? (await one("SELECT b.*, l.number FROM bookings b JOIN lockers l ON l.id = b.locker_id WHERE b.user_id = ? ORDER BY b.id DESC LIMIT 1", [user.id]));
  const [events, alerts, approvals, readings] = await Promise.all([
    query("SELECT e.id, e.type, e.created_at, l.number FROM events e JOIN lockers l ON l.id = e.locker_id WHERE e.user_id = ? ORDER BY e.id DESC LIMIT 10", [user.id]),
    query("SELECT a.id, a.message, a.created_at, l.number FROM alerts a JOIN lockers l ON l.id = a.locker_id WHERE a.user_id = ? AND a.created_at > ? ORDER BY a.id DESC LIMIT 10", [user.id, fromNow(-7 * DAY)]),
    booking ? query("SELECT id, photo, created_at FROM approvals WHERE booking_id = ? AND status = 'pending' AND created_at > ? ORDER BY id DESC", [booking.id, fromNow(-APPROVAL_MINUTES * MINUTE)]) : [],
    last && last.weight_in_grams !== null ? query("SELECT data FROM events WHERE locker_id = ? AND type = 'weight' AND JSON_EXTRACT(data, '$.booking_id') = ? ORDER BY id", [last.locker_id, last.id]) : [],
  ]);

  return {
    alerts: alerts.map((a) => ({ id: a.id, locker: a.number, message: a.message, at: a.created_at })),
    approvals: approvals.map((a) => ({ id: a.id, photo: a.photo, at: a.created_at })),
    receipt: last && last.weight_in_grams !== null ? { locker: last.number, in: last.weight_in_grams, out: last.weight_out_grams, readings: readings.map((e) => e.data.grams) } : null,
    booking: booking
      ? {
          locker: booking.number,
          location: booking.location,
          stage: booking.stage,
          stage_until: booking.stage_until,
          online: booking.seen_at !== null && booking.seen_at > fromNow(-20 * SECOND),
          started_at: booking.started_at,
          expires_at: booking.expires_at,
          door_closed: booking.door_closed === null ? null : Boolean(booking.door_closed),
          weight: booking.weight_grams,
          locked_until: isFuture(booking.locked_until) && !adminOnly(booking) ? booking.locked_until : null,
          admin_only: adminOnly(booking),
          need_email: booking.failed_attempts >= OWNER_ATTEMPTS,
        }
      : null,
    events: events.map((e) => ({ id: e.id, type: e.type, locker: e.number, at: e.created_at })),
  };
}

/** กำลังเลือกช่องบนเว็บ: จองไว้ให้ชั่วคราว ช่องเป็นสีน้ำเงินและคนอื่นเลือกไม่ได้ หน้าเว็บต่อเวลาเรื่อยๆ */
export function hold({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  return transaction(async () => {
    await run("UPDATE lockers SET held_by = NULL, verifying_until = NULL WHERE held_by = ? AND id <> ?", [user.id, lockerId]);
    const locker = await one("SELECT * FROM lockers WHERE id = ? AND hidden = 0 FOR UPDATE", [lockerId]);
    if (!locker || locker.status !== "available" || heldByOther(locker, user)) return fail("ช่องนี้มีคนกำลังใช้อยู่ กรุณาเลือกช่องอื่น", 409);
    await run("UPDATE lockers SET held_by = ?, verifying_until = ? WHERE id = ?", [user.id, fromNow(HOLD_SECONDS * SECOND), lockerId]);
    return OK;
  });
}

export async function releaseHold({ user }: AuthContext) {
  await run("UPDATE lockers SET held_by = NULL, verifying_until = NULL WHERE held_by = ?", [user.id]);
  return OK;
}

const heldByOther = (locker: Row, user: Row) => isFuture(locker.verifying_until) && locker.held_by !== null && locker.held_by !== user.id;

/** จองและตั้ง PIN บนเว็บ ตู้ยังไม่เปิดจนกว่าจะไปกด PIN ที่ตู้ */
export async function store({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  const pin = v.pin(body);
  // ผู้ใช้เลือกเองว่าจะฝากกี่ชั่วโมง บังคับเลือก
  const hours = v.integer(body, "hours", "จำนวนชั่วโมง", 1, MAX_HOURS);
  if (!user.face_descriptor) return fail("กรุณาลงทะเบียนใบหน้าก่อนฝากของ", 409);
  const pinHash = await hash(pin);
  await expireStages();

  try {
    return await transaction(async () => {
      if (await one("SELECT id FROM bookings WHERE active_user_id = ?", [user.id])) return fail("คุณมีช่องที่ฝากอยู่แล้ว จองได้คนละ 1 ช่อง", 409);

      const locker = await one("SELECT * FROM lockers WHERE id = ? AND hidden = 0 FOR UPDATE", [lockerId]);
      if (!locker) return fail("ไม่พบช่องนี้", 422);
      if (locker.status !== "available" || heldByOther(locker, user)) return fail("ช่องนี้ไม่ว่างแล้ว กรุณาเลือกช่องอื่น", 409);
      const place = await one("SELECT price_per_hour FROM locations WHERE id = ?", [locker.location_id]);

      const { insertId } = await run(
        "INSERT INTO bookings (user_id, locker_id, active_user_id, active_locker_id, pin_hash, amount, started_at, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [user.id, locker.id, user.id, locker.id, pinHash, place?.price_per_hour * hours /* ยังไม่เรียกเก็บจริง */, now(), fromNow(hours * HOUR), now(), now()],
      );
      await setStage(insertId, "reserved", RESERVE_MINUTES);
      await run("UPDATE lockers SET status = 'occupied', held_by = NULL, verifying_until = NULL, updated_at = ? WHERE id = ?", [now(), locker.id]);
      await record(locker.id, user.id, "reserve");
      return json({ locker: locker.number }, 201);
    });
  } catch (e) {
    if (isDuplicate(e)) return fail("ช่องนี้ถูกจองไปแล้ว กรุณาเลือกใหม่", 409);
    throw e;
  }
}

/** ยกเลิกการจองก่อนไปกดที่ตู้ */
export async function cancel({ user }: AuthContext) {
  return transaction(async () => {
    const booking = await one("SELECT * FROM bookings WHERE active_user_id = ? FOR UPDATE", [user.id]);
    if (booking?.stage !== "reserved") return fail("ยกเลิกได้เฉพาะก่อนกด PIN ที่ตู้", 409);
    await finishBooking(booking);
    await record(booking.locker_id, user.id, "reserve_cancelled");
    return OK;
  });
}

type Mistake = "pin_failed" | "face_failed";
const MISTAKE: Record<Mistake, string> = { pin_failed: "PIN ไม่ถูกต้อง", face_failed: "ใบหน้าไม่ตรงกับที่ลงทะเบียน" };
const NEED_EMAIL = `ยืนยันผิดครบ ${OWNER_ATTEMPTS} ครั้ง ต้องยืนยันทางอีเมลที่หน้ารับของ`;
const ADMIN_ONLY = "ช่องนี้ถูกล็อกแล้ว ต้องให้ผู้ดูแลเปิดให้เท่านั้น";

const setAttempts = (booking: Row, attempts: number) => run("UPDATE bookings SET failed_attempts = ?, updated_at = ? WHERE id = ?", [attempts, now(), booking.id]);

/** เจ้าของยืนยันผิด: ครบกำหนดแล้วใช้ PIN และใบหน้าไม่ได้อีก ต้องยืนยันทางอีเมล */
export async function wrong(booking: Row, type: Mistake) {
  const attempts = booking.failed_attempts + 1;
  await record(booking.locker_id, booking.user_id, type);
  await setAttempts(booking, attempts);
  if (attempts < OWNER_ATTEMPTS) return fail(`${MISTAKE[type]} เหลืออีก ${OWNER_ATTEMPTS - attempts} ครั้ง`, 422);
  await raiseAlert(booking.locker_id, booking.user_id, "warning", NEED_EMAIL_MESSAGE);
  return fail(NEED_EMAIL, 423);
}

/** คนมารับแทนกรอก PIN ผิด: ครบกำหนดแล้วล็อกช่องชั่วคราวและแจ้งเตือน ไม่กระทบจำนวนครั้งของเจ้าของ */
async function wrongByOther(booking: Row, userId: number) {
  const key = `other-pin:${booking.id}`;
  const attempts = Number((await get(key)) ?? 0) + 1;
  await record(booking.locker_id, userId, "pin_failed");
  await put(key, String(attempts % OTHER_ATTEMPTS), DAY / SECOND);
  if (attempts < OTHER_ATTEMPTS) return fail(`PIN ไม่ถูกต้อง เหลืออีก ${OTHER_ATTEMPTS - attempts} ครั้ง`, 422);
  await run("UPDATE bookings SET locked_until = ?, updated_at = ? WHERE id = ?", [fromNow(LOCK_MINUTES * MINUTE), now(), booking.id]);
  await createAlert(booking.locker_id, booking.user_id, "urgent", `ยืนยันตัวตนผิด ${OTHER_ATTEMPTS} ครั้ง`);
  return fail(`ยืนยันผิดครบ ${OTHER_ATTEMPTS} ครั้ง ล็อกช่อง ${LOCK_MINUTES} นาที`, 423);
}

const locked = (booking: Row) => (isFuture(booking.locked_until) ? fail(adminOnly(booking) ? ADMIN_ONLY : "ช่องถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง", 423) : null);

/** ล็อกแถวการจองของผู้ใช้ไว้ตลอดการตรวจ กันยิงเดา PIN พร้อมกัน */
const withActiveBooking = <T>(user: Row, action: (booking: Row) => Promise<T>) =>
  transaction(async () => {
    const booking = await one("SELECT * FROM bookings WHERE active_user_id = ? FOR UPDATE", [user.id]);
    if (!booking) return fail("คุณไม่มีช่องที่ฝากอยู่", 404);
    const stop = locked(booking);
    if (stop) return stop;
    await run("UPDATE lockers SET verifying_until = NULL WHERE id = ?", [booking.locker_id]);
    return action(booking);
  });

/** เหมือนกัน แต่ใช้ได้เฉพาะตอนที่ยังผิดไม่ครบกำหนด */
const withTrustedBooking = <T>(user: Row, action: (booking: Row) => Promise<T>) =>
  withActiveBooking(user, async (booking) => (booking.failed_attempts >= OWNER_ATTEMPTS ? fail(NEED_EMAIL, 423) : action(booking)));

/** เหมือนกัน สำหรับคนมารับของแทน */
const withOtherBooking = <T>(user: Row, lockerId: number, action: (booking: Row) => Promise<T>) =>
  transaction(async () => {
    const booking = await one("SELECT * FROM bookings WHERE active_locker_id = ? FOR UPDATE", [lockerId]);
    if (!booking || booking.user_id === user.id) return fail("ไม่พบของฝากของผู้อื่นในช่องนี้", 404);
    return locked(booking) ?? action(booking);
  });

const GO_TO_LOCKER = "ไปกด PIN ที่ตู้ก่อน แล้วค่อยกลับมายืนยัน";

/** สแกนหน้าบนมือถือ หลังจากกด PIN ที่ตู้แล้ว ผ่านแล้วต้องไปกดเปิดที่ตู้เอง */
export function verifyFace({ body, user }: AuthContext) {
  const descriptor = v.descriptor(body);
  return withTrustedBooking(user, async (booking) => {
    if (booking.stage !== "requested") return fail(GO_TO_LOCKER, 409);
    if (!faceMatches(user.face_descriptor, descriptor)) return wrong(booking, "face_failed");
    await record(booking.locker_id, user.id, "face_ok");
    return approve(booking);
  });
}

const codeKey = (booking: Row) => `retrieve:${booking.id}`;

/** ส่งรหัสไปที่อีเมลของเจ้าของ ใช้ได้เมื่อกด PIN ที่ตู้แล้ว (แต่สแกนหน้าไม่ผ่าน) หรือยืนยันผิดครบกำหนดแล้ว */
export async function sendCode({ user }: AuthContext) {
  requireMail("กรุณาติดต่อผู้ดูแล");
  const code = await withActiveBooking(user, async (booking) => {
    if (booking.stage !== "requested" && booking.failed_attempts < OWNER_ATTEMPTS) return fail(GO_TO_LOCKER, 409);
    return issueOtp(codeKey(booking), CODE_MINUTES);
  });
  if (typeof code !== "string") return code;

  try {
    await sendMail({
      to: user.email,
      subject: "รหัส OTP สำหรับเปิดตู้",
      lines: ["รหัส OTP ของคุณสำหรับเปิดตู้รับของ", `ใช้ได้ ${CODE_MINUTES} นาที และใช้ได้ครั้งเดียว ห้ามบอกใคร`, "ถ้าคุณไม่ได้ขอ แปลว่ามีคนพยายามเปิดตู้ของคุณ กรุณาแจ้งผู้ดูแล"],
      code,
    });
  } catch (e) {
    console.error("ส่งอีเมลไม่สำเร็จ", e);
    return fail("ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ หรือติดต่อผู้ดูแล", 502);
  }
  return { message: `ส่งรหัสไปที่ ${user.email} แล้ว` };
}

/** กรอกรหัสจากอีเมลถูก ไปกดเปิดที่ตู้ได้ ผิดครบกำหนด (นับรวมทุกรหัสที่ขอ) ล็อกจนกว่าผู้ดูแลจะเปิด */
export function verifyCode({ body, user }: AuthContext) {
  const code = String(body.code ?? "");
  if (!/^\d{6}$/.test(code)) return fail("กรุณากรอกรหัส 6 หลัก", 422);
  return withActiveBooking(user, async (booking) => {
    if (await consumeOtp(codeKey(booking), code)) {
      await record(booking.locker_id, user.id, "email_ok");
      return approve(booking);
    }

    const key = `code-failed:${booking.id}`;
    const attempts = Number((await get(key)) ?? 0) + 1;
    await put(key, String(attempts), (365 * DAY) / SECOND);
    await record(booking.locker_id, user.id, "email_failed");
    if (attempts < OWNER_ATTEMPTS) return fail(`รหัสไม่ถูกต้องหรือหมดอายุ เหลืออีก ${OWNER_ATTEMPTS - attempts} ครั้ง`, 422);
    await run("UPDATE bookings SET locked_until = ?, updated_at = ? WHERE id = ?", [UNTIL_ADMIN, now(), booking.id]);
    await raiseAlert(booking.locker_id, user.id, "urgent", EMAIL_LOCK_MESSAGE);
    return fail(ADMIN_ONLY, 423);
  });
}

/** ผู้ใช้เริ่มสแกนหน้า ให้ไฟช่องเป็นสีน้ำเงินชั่วครู่ */
export async function verifying({ user }: AuthContext) {
  await run("UPDATE lockers SET verifying_until = ? WHERE id = (SELECT locker_id FROM bookings WHERE active_user_id = ?)", [fromNow(30 * SECOND), user.id]);
  return OK;
}

/** ลืม PIN: ยืนยันด้วยใบหน้าแล้วตั้งใหม่ */
export function resetPin({ body, user }: AuthContext) {
  const pin = v.pin(body);
  const descriptor = v.descriptor(body);
  return withTrustedBooking(user, async (booking) => {
    if (!faceMatches(user.face_descriptor, descriptor)) return wrong(booking, "face_failed");
    await run("UPDATE bookings SET pin_hash = ?, failed_attempts = 0, updated_at = ? WHERE id = ?", [await hash(pin), now(), booking.id]);
    await record(booking.locker_id, user.id, "pin_reset");
    return OK;
  });
}

export function checkOtherPin({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  const pin = v.pin(body);
  return withOtherBooking(user, lockerId, async (booking) => ((await check(pin, booking.pin_hash)) ? OK : wrongByOther(booking, user.id)));
}

/** คนอื่นมารับแทน: PIN ถูกแต่หน้าไม่ตรง ให้เจ้าของตัดสินใจ */
export function requestApproval({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  const pin = v.pin(body);
  const photo = v.text(body, "photo", "รูปถ่าย", 200_000);
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]*$/.test(photo)) return fail("รูปถ่ายไม่ถูกต้อง", 422);
  return withOtherBooking(user, lockerId, async (booking) => {
    if (!(await check(pin, booking.pin_hash))) return wrongByOther(booking, user.id);
    await run("DELETE FROM approvals WHERE booking_id = ? AND requester_id = ?", [booking.id, user.id]);
    const { insertId } = await run("INSERT INTO approvals (booking_id, requester_id, photo, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", [booking.id, user.id, photo, now(), now()]);
    await raiseAlert(booking.locker_id, booking.user_id, "warning", WAITING_MESSAGE);
    await record(booking.locker_id, user.id, "approval_requested");
    return json({ id: insertId }, 201);
  });
}

export async function approvalStatus({ params: [id], user }: AuthContext) {
  const approval = await one("SELECT status, created_at FROM approvals WHERE id = ? AND requester_id = ?", [id, user.id]);
  if (!approval) return fail("ไม่พบคำขอนี้", 404);
  return { status: approval.status === "pending" && !isWaiting(approval) ? "expired" : approval.status };
}

export function decide({ params: [id], body, user }: AuthContext) {
  const allow = v.boolean(body, "allow", "คำตอบ");
  return withActiveBooking(user, async (booking) => {
    const approval = await one("SELECT id, status, created_at FROM approvals WHERE id = ? AND booking_id = ?", [id, booking.id]);
    if (!approval || !isWaiting(approval)) return fail("คำขอนี้หมดอายุแล้ว", 404);

    await run("UPDATE approvals SET status = ?, photo = NULL, updated_at = ? WHERE id = ?", [allow ? "allowed" : "denied", now(), approval.id]);
    await resolveAlerts(booking.locker_id, [WAITING_MESSAGE]);
    await record(booking.locker_id, user.id, allow ? "approval_allowed" : "approval_denied");
    if (allow) {
      if (booking.stage === "reserved") return fail("ยังไม่ได้ฝากของในช่องนี้", 409);
      await approve(booking); // คนมารับกดเปิดที่ตู้ได้
    } else {
      await run("UPDATE bookings SET locked_until = ?, updated_at = ? WHERE id = ?", [fromNow(LOCK_MINUTES * MINUTE), now(), booking.id]);
      await raiseAlert(booking.locker_id, booking.user_id, "urgent", "เจ้าของปฏิเสธคำขอรับของ");
    }
    return OK;
  });
}
