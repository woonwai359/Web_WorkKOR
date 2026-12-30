import { fromNow, HOUR, isFuture, MINUTE, now, SECOND } from "./clock.ts";
import { isDuplicate, one, query, run, transaction, type Row } from "./db.ts";
import { fail, json, type AuthContext } from "./http.ts";
import { APPROVAL_MINUTES, createAlert, finishBooking, isWaiting, raiseAlert, record, requestOpen, resolveAlerts, WAITING_MESSAGE } from "./lockers.ts";
import { check, faceMatches, hash } from "./secret.ts";
import * as v from "./validate.ts";

const OK = { ok: true };
const MAX_HOURS = 24;
const MAX_ATTEMPTS = 3;
const LOCK_MINUTES = 5;
const DAY = 24 * HOUR;

export async function show({ user }: AuthContext) {
  const booking = await one(
    "SELECT b.*, l.number, l.door_closed, l.weight_grams, p.name AS location FROM bookings b JOIN lockers l ON l.id = b.locker_id JOIN locations p ON p.id = l.location_id WHERE b.active_user_id = ?",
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
          started_at: booking.started_at,
          expires_at: booking.expires_at,
          door_closed: booking.door_closed === null ? null : Boolean(booking.door_closed),
          weight: booking.weight_grams,
          locked_until: isFuture(booking.locked_until) ? booking.locked_until : null,
        }
      : null,
    events: events.map((e) => ({ id: e.id, type: e.type, locker: e.number, at: e.created_at })),
  };
}

export async function store({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  const pin = v.pin(body);
  // ผู้ใช้เลือกเองว่าจะฝากกี่ชั่วโมง บังคับเลือก
  const hours = v.integer(body, "hours", "จำนวนชั่วโมง", 1, MAX_HOURS);
  if (!user.face_descriptor) return fail("กรุณาลงทะเบียนใบหน้าก่อนฝากของ", 409);
  const pinHash = await hash(pin);

  try {
    return await transaction(async () => {
      if (await one("SELECT id FROM bookings WHERE active_user_id = ?", [user.id])) return fail("คุณมีช่องที่ฝากอยู่แล้ว จองได้คนละ 1 ช่อง", 409);

      const locker = await one("SELECT * FROM lockers WHERE id = ? FOR UPDATE", [lockerId]);
      if (!locker) return fail("ไม่พบช่องนี้", 422);
      if (locker.status !== "available") return fail("ช่องนี้ไม่ว่างแล้ว กรุณาเลือกช่องอื่น", 409);
      const place = await one("SELECT price_per_hour FROM locations WHERE id = ?", [locker.location_id]);

      await run(
        "INSERT INTO bookings (user_id, locker_id, active_user_id, active_locker_id, pin_hash, amount, started_at, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [user.id, locker.id, user.id, locker.id, pinHash, place?.price_per_hour * hours /* ยังไม่เรียกเก็บจริง */, now(), fromNow(hours * HOUR), now(), now()],
      );
      await run("UPDATE lockers SET status = 'occupied' WHERE id = ?", [locker.id]);
      await requestOpen(locker.id);
      await record(locker.id, user.id, "deposit");
      return json({ locker: locker.number }, 201);
    });
  } catch (e) {
    if (isDuplicate(e)) return fail("ช่องนี้ถูกจองไปแล้ว กรุณาเลือกใหม่", 409);
    throw e;
  }
}

/** ผิดแล้วนับครั้ง ครบกำหนดให้ล็อกช่องและแจ้งเตือน */
async function wrong(booking: Row, userId: number, type: "pin_failed" | "face_failed") {
  const attempts = booking.failed_attempts + 1;
  await record(booking.locker_id, userId, type);
  if (attempts < MAX_ATTEMPTS) {
    await run("UPDATE bookings SET failed_attempts = ?, updated_at = ? WHERE id = ?", [attempts, now(), booking.id]);
    return fail(`${type === "pin_failed" ? "PIN ไม่ถูกต้อง" : "ใบหน้าไม่ตรงกับที่ลงทะเบียน"} เหลืออีก ${MAX_ATTEMPTS - attempts} ครั้ง`, 422);
  }
  await run("UPDATE bookings SET failed_attempts = 0, locked_until = ?, updated_at = ? WHERE id = ?", [fromNow(LOCK_MINUTES * MINUTE), now(), booking.id]);
  await createAlert(booking.locker_id, booking.user_id, "urgent", `ยืนยันตัวตนผิด ${MAX_ATTEMPTS} ครั้ง`);
  return fail(`ยืนยันผิดครบ ${MAX_ATTEMPTS} ครั้ง ล็อกช่อง ${LOCK_MINUTES} นาที`, 423);
}

const LOCKED = "ช่องถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง";

/** ล็อกแถวการจองของผู้ใช้ไว้ตลอดการตรวจ กันยิงเดา PIN พร้อมกัน */
const withActiveBooking = <T>(user: Row, action: (booking: Row) => Promise<T>) =>
  transaction(async () => {
    const booking = await one("SELECT * FROM bookings WHERE active_user_id = ? FOR UPDATE", [user.id]);
    if (!booking) return fail("คุณไม่มีช่องที่ฝากอยู่", 404);
    if (isFuture(booking.locked_until)) return fail(LOCKED, 423);
    await run("UPDATE lockers SET verifying_until = NULL WHERE id = ?", [booking.locker_id]);
    return action(booking);
  });

/** เหมือนกัน สำหรับคนมารับของแทน */
const withOtherBooking = <T>(user: Row, lockerId: number, action: (booking: Row) => Promise<T>) =>
  transaction(async () => {
    const booking = await one("SELECT * FROM bookings WHERE active_locker_id = ? FOR UPDATE", [lockerId]);
    if (!booking || booking.user_id === user.id) return fail("ไม่พบของฝากของผู้อื่นในช่องนี้", 404);
    if (isFuture(booking.locked_until)) return fail(LOCKED, 423);
    return action(booking);
  });

export function retrieve({ body, user }: AuthContext) {
  const pin = v.pin(body);
  const descriptor = v.descriptor(body);
  return withActiveBooking(user, async (booking) => {
    if (!(await check(pin, booking.pin_hash))) return wrong(booking, user.id, "pin_failed");
    if (!faceMatches(user.face_descriptor, descriptor)) return wrong(booking, user.id, "face_failed");
    await requestOpen(booking.locker_id);
    await finishBooking(booking);
    await record(booking.locker_id, user.id, "retrieve");
    return { locker: (await one("SELECT number FROM lockers WHERE id = ?", [booking.locker_id]))?.number };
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
  return withActiveBooking(user, async (booking) => {
    if (!faceMatches(user.face_descriptor, descriptor)) return wrong(booking, user.id, "face_failed");
    await run("UPDATE bookings SET pin_hash = ?, failed_attempts = 0, updated_at = ? WHERE id = ?", [await hash(pin), now(), booking.id]);
    await record(booking.locker_id, user.id, "pin_reset");
    return OK;
  });
}

/** ตรวจ PIN ก่อนให้สแกนหน้า ผิดแล้วนับรวมกับการล็อก 3 ครั้ง */
export function checkPin({ body, user }: AuthContext) {
  const pin = v.pin(body);
  return withActiveBooking(user, async (booking) => ((await check(pin, booking.pin_hash)) ? OK : wrong(booking, user.id, "pin_failed")));
}

export function checkOtherPin({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  const pin = v.pin(body);
  return withOtherBooking(user, lockerId, async (booking) => ((await check(pin, booking.pin_hash)) ? OK : wrong(booking, user.id, "pin_failed")));
}

/** คนอื่นมารับแทน: PIN ถูกแต่หน้าไม่ตรง ให้เจ้าของตัดสินใจ */
export function requestApproval({ body, user }: AuthContext) {
  const lockerId = v.integer(body, "locker_id", "ช่อง");
  const pin = v.pin(body);
  const photo = v.text(body, "photo", "รูปถ่าย", 200_000);
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]*$/.test(photo)) return fail("รูปถ่ายไม่ถูกต้อง", 422);
  return withOtherBooking(user, lockerId, async (booking) => {
    if (!(await check(pin, booking.pin_hash))) return wrong(booking, user.id, "pin_failed");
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
      await requestOpen(booking.locker_id);
      await finishBooking(booking);
    } else {
      await run("UPDATE bookings SET locked_until = ?, updated_at = ? WHERE id = ?", [fromNow(LOCK_MINUTES * MINUTE), now(), booking.id]);
      await raiseAlert(booking.locker_id, booking.user_id, "urgent", "เจ้าของปฏิเสธคำขอรับของ");
    }
    return OK;
  });
}
