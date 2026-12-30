import { fromNow, isFuture, now, SECOND } from "./clock.ts";
import { isDuplicate, one, query, run, transaction, type Row } from "./db.ts";
import { deviceSeen } from "./device.ts";
import { fail, HttpError, json, type AuthContext, type Context } from "./http.ts";
import { freeCell } from "./layout.ts";
import { finishBooking, lights, raiseAlert, record, requestOpen } from "./lockers.ts";
import { check, faceMatches } from "./secret.ts";
import * as v from "./validate.ts";

const OK = { ok: true };
const LOCKER_NAME = "CONCAT(p.name, ' · ', l.number)";

/** หาแถวตาม id ใน URL ไม่เจอตอบ 404 */
async function find(table: "alerts" | "locations" | "lockers" | "users", id: string): Promise<Row> {
  const row = await one(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  if (!row || row.hidden) throw new HttpError(404, "ไม่พบข้อมูล");
  return row;
}

export async function overview({ url }: AuthContext) {
  const filter = Object.fromEntries(url.searchParams);
  const where = ["e.type <> 'weight'"];
  const params: (string | number)[] = [];
  const add = (sql: string, value: string | number | null) => {
    if (value === null) return;
    where.push(sql);
    params.push(value);
  };
  add("e.locker_id = ?", v.isEmpty(filter.locker) ? null : v.integer(filter, "locker", "ช่อง", 0));
  add("l.location_id = ?", v.isEmpty(filter.location) ? null : v.integer(filter, "location", "จุดตั้งตู้", 0));
  const user = v.optionalText(filter, "user", "ผู้ใช้", 100);
  add("u.email LIKE ?", user && `%${user}%`);
  add("DATE(e.created_at) >= ?", v.optionalDate(filter, "from"));
  add("DATE(e.created_at) <= ?", v.optionalDate(filter, "to"));

  const [device, colors, locations, lockers, alerts, events] = await Promise.all([
    deviceSeen(),
    lights(),
    query("SELECT id, name, address, latitude, longitude, price_per_hour, shelves FROM locations WHERE hidden = 0 ORDER BY id"),
    query(`SELECT l.id, l.number, l.location_id, l.shelf, l.slot, l.has_item, l.seen_at, ${LOCKER_NAME} AS name, l.status, l.door_closed, l.weight_grams, b.started_at, b.expires_at, u.email
      FROM lockers l JOIN locations p ON p.id = l.location_id LEFT JOIN bookings b ON b.active_locker_id = l.id LEFT JOIN users u ON u.id = b.user_id WHERE l.hidden = 0 ORDER BY l.location_id, l.shelf, l.slot`),
    query(`SELECT a.*, ${LOCKER_NAME} AS locker FROM alerts a JOIN lockers l ON l.id = a.locker_id JOIN locations p ON p.id = l.location_id ORDER BY a.resolved_at IS NOT NULL, a.id DESC LIMIT 100`),
    query(`SELECT e.*, ${LOCKER_NAME} AS locker, u.email FROM events e JOIN lockers l ON l.id = e.locker_id JOIN locations p ON p.id = l.location_id LEFT JOIN users u ON u.id = e.user_id
      WHERE ${where.join(" AND ")} ORDER BY e.id DESC LIMIT 200`, params),
  ]);

  return {
    device,
    locations: locations.map(withCoordinates),
    lockers: lockers.map((l) => ({
      id: l.id, number: l.number, location_id: l.location_id, shelf: l.shelf, slot: l.slot, ...live(l),
      name: l.name, status: l.status, light: colors.get(l.id),
      door_closed: l.door_closed === null ? null : Boolean(l.door_closed), weight: l.weight_grams,
      user: l.email, started_at: l.started_at, overdue: l.expires_at !== null && l.expires_at < now(),
    })),
    alerts: alerts.map((a) => ({
      id: a.id, locker: a.locker, message: a.message, level: a.level,
      acknowledged: a.acknowledged_at !== null, at: a.created_at, resolved: a.resolved_at !== null,
    })),
    events: events.map((e) => ({ id: e.id, at: e.created_at, locker: e.locker, user: e.email, type: e.type, reason: e.data?.reason ?? null })),
  };
}

/** สถานะจริงจากบอร์ด บอกเฉพาะตอนที่บอร์ดยังติดต่ออยู่ */
const live = (l: Row) => {
  const online = l.seen_at !== null && l.seen_at > fromNow(-20 * SECOND);
  return { online, has_item: online && l.has_item !== null ? Boolean(l.has_item) : null };
};

// MySQL ส่ง decimal มาเป็นข้อความ
const withCoordinates = (l: Row) => ({ ...l, latitude: l.latitude === null ? null : Number(l.latitude), longitude: l.longitude === null ? null : Number(l.longitude) });

/** รายการจุดตั้งตู้และสีไฟ หน้าแรกใช้ ไม่ต้องล็อกอิน */
export async function publicLocations({ user }: Context) {
  const [colors, locations, lockers] = await Promise.all([
    lights(),
    query("SELECT id, name, address, latitude, longitude, price_per_hour, shelves FROM locations WHERE hidden = 0 ORDER BY id"),
    query("SELECT id, location_id, number, status, shelf, slot, has_item, seen_at, held_by, verifying_until FROM lockers WHERE hidden = 0 ORDER BY location_id, shelf, slot"),
  ]);
  return { data: locations.map((p) => ({ ...withCoordinates(p), lockers: lockers.filter((l) => l.location_id === p.id).map(({ has_item, seen_at, held_by, verifying_until, ...l }) => ({ ...l, ...live({ has_item, seen_at }), mine: !!user && held_by === user.id && isFuture(verifying_until), light: colors.get(l.id) })) })) };
}

export async function updateAlert({ params: [id], body }: AuthContext) {
  const alert = await find("alerts", id);
  const column = v.choice(body, "action", ["acknowledge", "resolve"]) === "resolve" ? "resolved_at" : "acknowledged_at";
  await run(`UPDATE alerts SET ${column} = ?, updated_at = ? WHERE id = ?`, [now(), now(), alert.id]);
  return OK;
}

/** เปิดฉุกเฉิน: ยืนยันตัวแอดมินซ้ำ (รหัสผ่านหรือใบหน้า) บันทึกเหตุผล แจ้งเจ้าของ และปิดการจอง */
export async function openLocker({ params: [id], body, user: admin }: AuthContext) {
  const locker = await find("lockers", id);
  const reason = v.text(body, "reason", "เหตุผล", 200);
  if (!v.isEmpty(body.password)) {
    if (!admin.password || !(await check(String(body.password), admin.password))) return fail("รหัสผ่านไม่ถูกต้อง", 422);
  } else if (!faceMatches(admin.face_descriptor, v.descriptor(body))) {
    return fail("ใบหน้าผู้ดูแลไม่ตรง", 422);
  }

  await transaction(async () => {
    const booking = await one("SELECT * FROM bookings WHERE active_locker_id = ? FOR UPDATE", [locker.id]);
    await requestOpen(locker.id);
    if (booking) {
      await finishBooking(booking);
      await raiseAlert(locker.id, booking.user_id, "warning", `ผู้ดูแลเปิดช่องของคุณ: ${reason}`);
    }
    await record(locker.id, admin.id, "admin_open", { reason });
  });
  return OK;
}

/** สลับปิดซ่อม / พร้อมใช้ เฉพาะช่องที่ไม่มีของฝาก */
export async function maintenance({ params: [id], user }: AuthContext) {
  await find("lockers", id);
  return transaction(async () => {
    const locker = await one("SELECT id, status FROM lockers WHERE id = ? FOR UPDATE", [id]);
    if (!locker || (await one("SELECT id FROM bookings WHERE active_locker_id = ?", [locker.id]))) return fail("ช่องนี้มีของฝากอยู่", 409);
    await run("UPDATE lockers SET status = ?, updated_at = ? WHERE id = ?", [locker.status === "out_of_service" ? "available" : "out_of_service", now(), locker.id]);
    await record(locker.id, user.id, "maintenance");
    return OK;
  });
}

function locationData(body: Record<string, unknown>) {
  const name = v.text(body, "name", "ชื่อจุดตั้งตู้", 100);
  const address = v.text(body, "address", "ที่อยู่", 200);
  if (v.isEmpty(body.latitude) !== v.isEmpty(body.longitude)) throw new HttpError(422, "กรุณากรอกละติจูดและลองจิจูดให้ครบทั้งคู่");
  if (v.isEmpty(body.latitude)) return [name, address, null, null];
  return [name, address, v.number(body, "latitude", "ละติจูด", -90, 90), v.number(body, "longitude", "ลองจิจูด", -180, 180)];
}

const uniqueName = <T>(work: Promise<T>) =>
  work.catch((e) => {
    throw isDuplicate(e) ? new HttpError(422, "มีจุดตั้งตู้ชื่อนี้แล้ว") : e;
  });

export async function createLocation({ body }: AuthContext) {
  await uniqueName(run("INSERT INTO locations (name, address, latitude, longitude, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [...locationData(body), now(), now()]));
  return json(OK, 201);
}

export async function updateLocation({ params: [id], body }: AuthContext) {
  const location = await find("locations", id);
  await uniqueName(run("UPDATE locations SET name = ?, address = ?, latitude = ?, longitude = ?, updated_at = ? WHERE id = ?", [...locationData(body), now(), location.id]));
  return OK;
}

export async function deleteLocation({ params: [id] }: AuthContext) {
  const location = await find("locations", id);
  return transaction(async () => {
    const lockers = await query("SELECT * FROM lockers WHERE location_id = ? FOR UPDATE", [location.id]);
    if (await one("SELECT b.id FROM bookings b JOIN lockers l ON l.id = b.active_locker_id WHERE l.location_id = ? LIMIT 1", [location.id])) return fail("จุดนี้มีของฝากอยู่ ต้องรับของให้หมดก่อน", 409);
    for (const locker of lockers) await removeLocker(locker);
    if (await one("SELECT id FROM lockers WHERE location_id = ? LIMIT 1", [location.id])) {
      // ยังมีประวัติอ้างถึง จึงซ่อนไว้ และเปลี่ยนชื่อเพื่อให้ใช้ชื่อเดิมตั้งจุดใหม่ได้
      await run("UPDATE locations SET hidden = 1, name = CONCAT(LEFT(name, 200), ' (ลบแล้ว ', id, ')') WHERE id = ?", [location.id]);
    } else await run("DELETE FROM locations WHERE id = ?", [location.id]);
    return OK;
  });
}

export async function updatePrice({ params: [id], body }: AuthContext) {
  const location = await find("locations", id);
  await run("UPDATE locations SET price_per_hour = ?, updated_at = ? WHERE id = ?", [v.integer(body, "price_per_hour", "ราคา", 0, 1000), now(), location.id]);
  return OK;
}

export async function addLocker({ params: [id], body }: AuthContext) {
  const location = await find("locations", id);
  const number = v.text(body, "number", "เลขช่อง", 10);
  // เลขช่องต้องไม่ซ้ำกันทั้งระบบ เพราะตู้ ESP32 อ้างช่องด้วยเลขนี้
  return transaction(async () => {
    const old = await one("SELECT id, hidden FROM lockers WHERE number = ? FOR UPDATE", [number]);
    if (old && !old.hidden) return fail("มีช่องเลขนี้แล้ว", 422);
    const { shelf, slot } = await freeCell(location.id);
    // ช่องที่เคยลบไว้ เอากลับมาพร้อมประวัติเดิม
    if (old) await run("UPDATE lockers SET hidden = 0, status = 'available', location_id = ?, shelf = ?, slot = ?, updated_at = ? WHERE id = ?", [location.id, shelf, slot, now(), old.id]);
    else await run("INSERT INTO lockers (location_id, number, shelf, slot, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [location.id, number, shelf, slot, now(), now()]);
    return json(OK, 201);
  });
}

/** ลบช่อง ถ้ามีประวัติหรือมาจากบอร์ดจะซ่อนไว้แทน ประวัติจึงไม่หาย และบอร์ดไม่สร้างกลับมาเอง */
async function removeLocker(locker: Row) {
  let used = locker.seen_at !== null;
  for (const table of ["bookings", "events", "alerts"]) used ||= !!(await one(`SELECT id FROM ${table} WHERE locker_id = ? LIMIT 1`, [locker.id]));
  if (used) await run("UPDATE lockers SET hidden = 1, open_requested_at = NULL, updated_at = ? WHERE id = ?", [now(), locker.id]);
  else await run("DELETE FROM lockers WHERE id = ?", [locker.id]);
}

export async function deleteLocker({ params: [id] }: AuthContext) {
  const locker = await find("lockers", id);
  return transaction(async () => {
    const current = await one("SELECT * FROM lockers WHERE id = ? FOR UPDATE", [locker.id]);
    if (await one("SELECT id FROM bookings WHERE active_locker_id = ?", [locker.id])) return fail("ช่องนี้มีของฝากอยู่", 409);
    if (current) await removeLocker(current);
    return OK;
  });
}

export async function users() {
  const rows = await query("SELECT u.*, l.number AS locker FROM users u LEFT JOIN bookings b ON b.active_user_id = u.id LEFT JOIN lockers l ON l.id = b.locker_id ORDER BY u.id");
  return {
    users: rows.map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role,
      verified: u.email_verified_at !== null, google: u.google_id !== null, has_face: u.face_descriptor !== null,
      locker: u.locker, joined: u.created_at,
    })),
  };
}

export async function updateRole({ params: [id], body, user: admin }: AuthContext) {
  const user = await find("users", id);
  const role = v.choice(body, "role", ["user", "admin"]);
  // กันลดสิทธิ์ตัวเองจนไม่เหลือผู้ดูแล
  if (user.id === admin.id) return fail("เปลี่ยนสิทธิ์ของตัวเองไม่ได้", 409);
  await run("UPDATE users SET role = ?, updated_at = ? WHERE id = ?", [role, now(), user.id]);
  return OK;
}
