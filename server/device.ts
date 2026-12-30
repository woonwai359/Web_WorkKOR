import { get, put } from "./cache.ts";
import { fromNow, isFuture, MINUTE, now, SECOND } from "./clock.ts";
import { one, query, run, transaction, type Row } from "./db.ts";
import { freeCell } from "./layout.ts";
import { HttpError, type Context } from "./http.ts";
import { adminOnly, OWNER_ATTEMPTS, wrong } from "./booking.ts";
import { finishBooking, lights, raiseAlert, record, resolveAlerts } from "./lockers.ts";
import { check } from "./secret.ts";
import { REQUEST_MINUTES, setStage } from "./stage.ts";
import { sameText } from "./secret.ts";
import * as v from "./validate.ts";

/** API ของตู้ ESP32 ส่งคีย์ประจำเครื่องใน header X-Device-Key */
async function authorize(request: Request) {
  const key = process.env.DEVICE_KEY ?? "";
  if (!key || !sameText(key, request.headers.get("x-device-key") ?? "")) throw new HttpError(401, "คีย์ของตู้ไม่ถูกต้อง");
  await put("device_seen", now().toISOString(), 10 * 365 * 86400);
}

export async function deviceSeen() {
  const seen = (await get("device_seen")) ?? null;
  return { seen, online: seen !== null && new Date(seen) > fromNow(-30 * SECOND) };
}

export async function commands({ request }: Context) {
  await authorize(request);
  const open = await transaction(async () => {
    const pending = await query("SELECT id, number, open_requested_at FROM lockers WHERE open_requested_at IS NOT NULL ORDER BY id FOR UPDATE");
    for (const l of pending) await run("UPDATE lockers SET open_requested_at = NULL WHERE id = ?", [l.id]);
    // คำสั่งเก่าเกิน 1 นาทีถือว่าหมดอายุ กันตู้เปิดเองภายหลัง
    return pending.filter((l) => l.open_requested_at > fromNow(-MINUTE)).map((l) => l.number as string);
  });
  const [colors, lockers] = await Promise.all([lights(), query("SELECT id, number FROM lockers WHERE hidden = 0 ORDER BY id")]);
  // green | red | blue | yellow | alarm (แดงกะพริบ + เสียง) | off
  return { open, lights: Object.fromEntries(lockers.map((l) => [l.number, colors.get(l.id)])) };
}

const DOOR = "ประตูปิดไม่สนิท";
const TAMPER = "ตู้ถูกเปิดหรืองัดโดยไม่มีคำสั่ง";
const NO_ITEM = "ปิดประตูแล้วแต่ไม่พบของในตู้";
const LEFT_ITEM = "อาจมีของลืมไว้ในตู้";
const GONE = "ของหายโดยไม่มีการเปิดตู้";
const MAX_BOARD_LOCKERS = 12;
const BOARD_PLACE = "ตู้จาก Wokwi";

const commandedWithin = (locker: Row, ms: number) => locker.commanded_at !== null && locker.commanded_at > fromNow(-ms);

async function checkDoor(locker: Row, owner: number | null, closed: boolean, tamper = false) {
  if (closed) await resolveAlerts(locker.id, [DOOR]);
  // งัด = เปลี่ยนจากปิดเป็นเปิดโดยไม่มีคำสั่ง ส่วนเปิดตามคำสั่งแล้วลืมปิดเป็นแค่คำเตือน
  if (tamper || (!closed && locker.door_closed !== 0 && !commandedWithin(locker, 2 * MINUTE))) await raiseAlert(locker.id, owner, "urgent", TAMPER);
  else if (!closed && !commandedWithin(locker, MINUTE)) await raiseAlert(locker.id, owner, "warning", DOOR);
}

/** ช่องที่บอร์ดแจ้งมาแต่เว็บยังไม่มี: สร้างให้ ผู้ดูแลย้ายหรือเปลี่ยนชื่อจุดทีหลังได้ */
async function createFromBoard(number: string) {
  const { n } = (await one("SELECT COUNT(*) AS n FROM lockers WHERE seen_at IS NOT NULL AND hidden = 0"))!;
  if (n >= MAX_BOARD_LOCKERS) return;
  let place = await one("SELECT location_id AS id FROM lockers WHERE seen_at IS NOT NULL AND hidden = 0 ORDER BY id LIMIT 1");
  place ??= await one("SELECT id FROM locations WHERE name = ? AND hidden = 0", [BOARD_PLACE]);
  const id: number = place?.id ?? (await run("INSERT INTO locations (name, address, created_at, updated_at) VALUES (?, 'แก้ชื่อและที่อยู่ได้ในหน้าผู้ดูแล', ?, ?)", [BOARD_PLACE, now(), now()])).insertId;
  const { shelf, slot } = await freeCell(id);
  await run("INSERT INTO lockers (location_id, number, shelf, slot, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [id, number, shelf, slot, now(), now()]);
}

/**
 * บอร์ดส่งสถานะจริงของทุกช่อง และรับคำสั่งกับสีไฟกลับไปในครั้งเดียว
 * {"lockers":[{"number":"T1","item":true,"closed":true}]} -> {"open":["T1"],"lights":{"T1":"red"},"ready":["T2"]}
 */
export async function sync({ request, body }: Context) {
  await authorize(request);
  if (!Array.isArray(body.lockers) || !body.lockers.length || body.lockers.length > MAX_BOARD_LOCKERS) throw new HttpError(422, `ต้องส่ง 1–${MAX_BOARD_LOCKERS} ช่อง`);
  const reports = (body.lockers as Record<string, unknown>[]).map((r) => ({ number: v.text(r, "number", "เลขช่อง", 10), item: v.boolean(r, "item", "สถานะของ"), closed: v.boolean(r, "closed", "สถานะประตู") }));

  const { ids, open } = await transaction(async () => {
    const ids = new Map<number, string>();
    const open: string[] = [];
    for (const { number, item, closed } of reports) {
      let locker = await one("SELECT * FROM lockers WHERE number = ? FOR UPDATE", [number]);
      if (!locker) {
        await createFromBoard(number);
        locker = await one("SELECT * FROM lockers WHERE number = ? FOR UPDATE", [number]);
      }
      if (!locker || locker.hidden) continue; // ผู้ดูแลลบช่องนี้ไปแล้ว
      ids.set(locker.id, number);

      let booking = await one("SELECT * FROM bookings WHERE active_locker_id = ?", [locker.id]);
      const owner: number | null = booking?.user_id ?? null;
      await run("UPDATE lockers SET has_item = ?, door_closed = ?, seen_at = ?, open_requested_at = NULL WHERE id = ?", [item, closed, now(), locker.id]);
      if (locker.open_requested_at > fromNow(-MINUTE)) open.push(number);

      await checkDoor(locker, owner, closed);

      // หยิบของแล้วปิดประตู = จบการฝาก (เผื่อบอร์ดส่งตอนเปิดไม่ทัน ให้รอ 20 วินาทีแล้วถือว่าปิดแล้ว)
      if (booking?.stage === "leaving" && closed && (locker.door_closed === 0 || !commandedWithin(locker, 20 * SECOND))) {
        await finishBooking(booking);
        await record(locker.id, booking.user_id, "retrieve");
        booking = undefined;
      }
      const filled = booking && booking.stage !== "reserved" && booking.stage !== "leaving" && closed;
      const settled = !commandedWithin(locker, 30 * SECOND); // เผื่อเวลาให้ใส่หรือหยิบของ
      if (filled && !item && locker.has_item && !commandedWithin(locker, 2 * MINUTE)) await raiseAlert(locker.id, owner, "urgent", GONE);
      if (!booking || item) await resolveAlerts(locker.id, [NO_ITEM]);
      else if (filled && settled) await raiseAlert(locker.id, owner, "warning", NO_ITEM);
      if (booking || !item) await resolveAlerts(locker.id, [LEFT_ITEM]);
      else if (closed && settled) await raiseAlert(locker.id, (await one("SELECT user_id FROM bookings WHERE locker_id = ? ORDER BY id DESC LIMIT 1", [locker.id]))?.user_id ?? null, "warning", LEFT_ITEM);
    }
    return { ids, open };
  });
  const colors = await lights();
  const approved = await query("SELECT active_locker_id AS id FROM bookings WHERE active_locker_id IS NOT NULL AND stage = 'approved'");
  return {
    open,
    lights: Object.fromEntries([...ids].map(([id, number]) => [number, colors.get(id)])),
    ready: approved.flatMap((b) => ids.get(b.id) ?? []), // สแกนหน้าผ่านแล้ว รอกดเปิดที่ตู้
  };
}

/**
 * แป้นกดที่ตู้: {"number":"T1","pin":"1234"} หรือกดเปิดหลังสแกนหน้าผ่าน {"number":"T1","open":true}
 * ตอบ result: open เปิดประตู | scan ไปสแกนหน้าบนเว็บ | ready สแกนผ่านแล้วกดเปิดได้ | pin ต้องกด PIN ก่อน
 *             wrong (left = เหลือกี่ครั้ง) | email ยืนยันทางอีเมล | locked รอผู้ดูแล | wait ล็อกชั่วคราว | empty ไม่มีการจอง
 */
export async function key({ request, body }: Context) {
  await authorize(request);
  const number = v.text(body, "number", "เลขช่อง", 10);
  const opening = body.open === true;
  const pin = opening ? "" : v.pin(body);
  await lights(); // ยกเลิกการจองที่หมดเวลาก่อน

  return transaction(async () => {
    const locker = await one("SELECT * FROM lockers WHERE number = ? AND hidden = 0 FOR UPDATE", [number]);
    const booking = locker && (await one("SELECT * FROM bookings WHERE active_locker_id = ? FOR UPDATE", [locker.id]));
    if (!locker || !booking) return { result: "empty" };
    if (adminOnly(booking)) return { result: "locked" };
    if (isFuture(booking.locked_until)) return { result: "wait" };
    const openDoor = async () => {
      await run("UPDATE lockers SET commanded_at = ?, updated_at = ? WHERE id = ?", [now(), now(), locker.id]);
      return { result: "open" };
    };

    if (opening) {
      if (booking.stage !== "approved") return { result: booking.stage === "requested" ? "scan" : "pin" };
      await setStage(booking.id, "leaving");
      return openDoor();
    }

    if (booking.failed_attempts >= OWNER_ATTEMPTS) return { result: "email" };
    if (!(await check(pin, booking.pin_hash))) {
      await wrong(booking, "pin_failed");
      const left = OWNER_ATTEMPTS - booking.failed_attempts - 1;
      return left > 0 ? { result: "wrong", left } : { result: "email" };
    }
    if (booking.stage === "reserved") {
      // เริ่มนับเวลาฝากตอนที่ตู้เปิดจริง
      const length = booking.expires_at.getTime() - booking.started_at.getTime();
      await run("UPDATE bookings SET started_at = ?, expires_at = ?, failed_attempts = 0 WHERE id = ?", [now(), fromNow(length), booking.id]);
      await setStage(booking.id, "stored");
      await record(locker.id, booking.user_id, "deposit");
      return openDoor();
    }
    if (booking.stage === "approved") return { result: "ready" };
    if (booking.stage === "leaving") return openDoor();
    if (booking.stage === "stored") await record(locker.id, booking.user_id, "scan_requested");
    await setStage(booking.id, "requested", REQUEST_MINUTES);
    return { result: "scan" };
  });
}

export async function status({ request, body }: Context) {
  await authorize(request);
  const number = v.text(body, "locker", "เลขช่อง", 10);
  const closed = v.boolean(body, "door_closed", "สถานะประตู");
  const weight = Math.max(0, v.integer(body, "weight_grams", "น้ำหนัก", -100, 100_000));
  const tamper = v.isEmpty(body.tamper) ? false : v.boolean(body, "tamper", "สถานะการงัด");

  return transaction(async () => {
    const locker = await one("SELECT * FROM lockers WHERE number = ? FOR UPDATE", [number]);
    if (!locker) throw new HttpError(422, "ไม่พบช่องนี้");
    const booking = await one("SELECT * FROM bookings WHERE active_locker_id = ?", [locker.id]);
    const owner: number | null = booking?.user_id ?? null;
    const commanded = commandedWithin(locker, 2 * MINUTE);
    await run("UPDATE lockers SET door_closed = ?, weight_grams = ?, updated_at = ? WHERE id = ?", [closed, weight, now(), locker.id]);

    await checkDoor(locker, owner, closed, tamper);

    if (closed && booking) {
      if (booking.weight_in_grams === null && weight > 20) {
        booking.weight_in_grams = weight;
        await run("UPDATE bookings SET weight_in_grams = ?, updated_at = ? WHERE id = ?", [weight, now(), booking.id]);
      }
      if (booking.weight_in_grams === null) await raiseAlert(locker.id, owner, "warning", NO_ITEM);
      else if (weight < booking.weight_in_grams - 50 && !commanded) await raiseAlert(locker.id, owner, "urgent", "น้ำหนักหายโดยไม่มีการเปิดตู้");

      const previous = await one("SELECT data FROM events WHERE locker_id = ? AND type = 'weight' AND JSON_EXTRACT(data, '$.booking_id') = ? ORDER BY id DESC LIMIT 1", [locker.id, booking.id]);
      if (!previous || Math.abs(previous.data.grams - weight) >= 10) await record(locker.id, null, "weight", { booking_id: booking.id, grams: weight });
    } else if (closed && weight > 50) {
      const last = await one("SELECT user_id FROM bookings WHERE locker_id = ? ORDER BY id DESC LIMIT 1", [locker.id]);
      await raiseAlert(locker.id, last?.user_id ?? null, "warning", LEFT_ITEM);
    }
    return { ok: true };
  });
}
