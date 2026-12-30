import { fromNow, isFuture, MINUTE, now } from "./clock.ts";
import { one, query, run, type Row } from "./db.ts";
import { expireStages } from "./stage.ts";

export const APPROVAL_MINUTES = 5;
export const WAITING_MESSAGE = "มีคนขอรับของแทน รอเจ้าของอนุญาต";

/** แจ้งเตือนเรื่องยืนยันตัวตน: มีผลกับไฟเฉพาะช่วงที่ช่องถูกล็อก และปิดเองเมื่อจบการจอง */
export const EMAIL_LOCK_MESSAGE = "กรอกรหัสอีเมลผิดครบ 5 ครั้ง รอผู้ดูแลเปิดให้";
export const NEED_EMAIL_MESSAGE = "ยืนยันตัวตนผิดครบ 5 ครั้ง ต้องยืนยันทางอีเมล";
const IDENTITY = ["ยืนยันตัวตนผิด 3 ครั้ง", "เจ้าของปฏิเสธคำขอรับของ", WAITING_MESSAGE, EMAIL_LOCK_MESSAGE, NEED_EMAIL_MESSAGE];

export type Light = "alarm" | "blue" | "yellow" | "green" | "off" | "red";

export const isWaiting = (approval: Row) => approval.status === "pending" && approval.created_at > fromNow(-APPROVAL_MINUTES * MINUTE);

/**
 * สีไฟของทุกช่อง ใช้กฎเดียวกันทั้งบนเว็บและที่ตู้
 * alarm = แดงกะพริบ+เสียง, yellow = มีปัญหาเล็กน้อย, blue = กำลังยืนยันตัวตน,
 * (รวมกำลังเลือกช่องบนเว็บ จองแล้วรอกดที่ตู้ และรอสแกนหน้า)
 * red = มีคนใช้, green = ว่าง, off = ปิดซ่อม
 */
export async function lights(): Promise<Map<number, Light>> {
  await expireStages();
  const [lockers, alerts, locked, waiting] = await Promise.all([
    query("SELECT id, status, verifying_until FROM lockers ORDER BY id"),
    query("SELECT locker_id, level, message FROM alerts WHERE resolved_at IS NULL"),
    query("SELECT locker_id FROM bookings WHERE active_locker_id IS NOT NULL AND locked_until > ?", [now()]),
    query("SELECT b.locker_id FROM approvals a JOIN bookings b ON b.id = a.booking_id WHERE a.status = 'pending' AND a.created_at > ? UNION SELECT locker_id FROM bookings WHERE active_locker_id IS NOT NULL AND stage <> 'stored'", [fromNow(-APPROVAL_MINUTES * MINUTE)]),
  ]);
  const lockedIds = new Set(locked.map((r) => r.locker_id));
  const waitingIds = new Set(waiting.map((r) => r.locker_id));
  const urgent = new Set<number>();
  const warning = new Set<number>();
  for (const a of alerts) {
    // พ้นเวลาล็อกแล้ว ไม่ต้องกะพริบต่อ (รายการยังอยู่ให้ผู้ดูแลเห็น)
    if (a.level === "urgent" && (!IDENTITY.includes(a.message) || lockedIds.has(a.locker_id))) urgent.add(a.locker_id);
    if (a.level === "warning") warning.add(a.locker_id);
  }

  return new Map(
    lockers.map((l): [number, Light] => {
      if (urgent.has(l.id)) return [l.id, "alarm"];
      if (waitingIds.has(l.id) || isFuture(l.verifying_until)) return [l.id, "blue"];
      if (warning.has(l.id)) return [l.id, "yellow"];
      return [l.id, l.status === "available" ? "green" : l.status === "out_of_service" ? "off" : "red"];
    }),
  );
}

/** สั่งให้ตู้เปิด ESP32 จะมารับคำสั่งที่ /api/device/commands */
export const requestOpen = (lockerId: number) => run("UPDATE lockers SET open_requested_at = ?, commanded_at = ?, updated_at = ? WHERE id = ?", [now(), now(), now(), lockerId]);

export const record = (lockerId: number, userId: number | null, type: string, data: object | null = null) =>
  run("INSERT INTO events (locker_id, user_id, type, data, created_at) VALUES (?, ?, ?, ?, ?)", [lockerId, userId, type, data && JSON.stringify(data), now()]);

export const createAlert = (lockerId: number, userId: number | null, level: "urgent" | "warning", message: string) =>
  run("INSERT INTO alerts (locker_id, user_id, level, message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [lockerId, userId, level, message, now(), now()]);

/** ไม่สร้างซ้ำถ้าเรื่องเดิมของช่องเดิมยังค้างอยู่ */
export async function raiseAlert(lockerId: number, userId: number | null, level: "urgent" | "warning", message: string) {
  const open = await one("SELECT id FROM alerts WHERE locker_id = ? AND user_id <=> ? AND message = ? AND resolved_at IS NULL LIMIT 1", [lockerId, userId, message]);
  if (!open) await createAlert(lockerId, userId, level, message);
}

export const resolveAlerts = (lockerId: number, messages: string[]) =>
  run(`UPDATE alerts SET resolved_at = ?, updated_at = ? WHERE locker_id = ? AND resolved_at IS NULL AND message IN (${messages.map(() => "?").join(", ")})`, [now(), now(), lockerId, ...messages]);

/** ปิดการจอง คืนช่อง และปล่อยสิทธิ์ "คนละ 1 ช่อง" */
export async function finishBooking(booking: Row) {
  await run(
    "UPDATE bookings SET ended_at = ?, stage_until = NULL, weight_out_grams = (SELECT weight_grams FROM lockers WHERE id = ?), active_user_id = NULL, active_locker_id = NULL, updated_at = ? WHERE id = ?",
    [now(), booking.locker_id, now(), booking.id],
  );
  await run("UPDATE lockers SET status = 'available', updated_at = ? WHERE id = ?", [now(), booking.locker_id]);
  // เจ้าของรับของได้แล้ว เรื่องยืนยันตัวตนถือว่าจบ ส่วนการงัดหรือน้ำหนักหายยังค้างให้ผู้ดูแลตรวจ
  await resolveAlerts(booking.locker_id, IDENTITY);
  await run("UPDATE approvals SET photo = NULL WHERE booking_id = ?", [booking.id]);
}
