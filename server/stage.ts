import { fromNow, MINUTE, now } from "./clock.ts";
import { one, query, run, transaction, type Row } from "./db.ts";
import { record } from "./lockers.ts";

/**
 * ขั้นตอนของการฝากหนึ่งครั้ง
 * reserved  จองและตั้ง PIN บนเว็บแล้ว รอไปกด PIN ที่ตู้ (หมดเวลา = ยกเลิก)
 * stored    กด PIN ที่ตู้ครั้งแรก ประตูเปิดให้ใส่ของ แล้วฝากไว้
 * requested กด PIN ที่ตู้เพื่อเอาของออก รอเจ้าของสแกนหน้าบนเว็บ
 * approved  สแกนหน้าผ่านแล้ว รอกดเปิดที่ตู้
 * leaving   ประตูเปิดให้หยิบของ ปิดประตูแล้วจบการฝาก
 */
export const RESERVE_MINUTES = 10;
export const REQUEST_MINUTES = 10;
export const APPROVE_MINUTES = 5;

export const setStage = (id: number, stage: string, minutes: number | null = null) =>
  run("UPDATE bookings SET stage = ?, stage_until = ?, updated_at = ? WHERE id = ?", [stage, minutes === null ? null : fromNow(minutes * MINUTE), now(), id]);

/** ขั้นที่หมดเวลาแล้ว: การจองถูกยกเลิก ส่วนคำขอเอาของออกกลับไปเป็นฝากไว้ตามเดิม */
export async function expireStages() {
  const rows = await query("SELECT id, user_id, locker_id, stage FROM bookings WHERE active_locker_id IS NOT NULL AND stage_until <= ?", [now()]);
  for (const b of rows) {
    await transaction(async () => {
      const fresh = await one("SELECT id FROM bookings WHERE id = ? AND stage = ? AND stage_until <= ? FOR UPDATE", [b.id, b.stage, now()]);
      if (!fresh) return;
      if (b.stage !== "reserved") return void (await setStage(b.id, "stored"));
      await run("UPDATE bookings SET ended_at = ?, stage_until = NULL, active_user_id = NULL, active_locker_id = NULL, updated_at = ? WHERE id = ?", [now(), now(), b.id]);
      await run("UPDATE lockers SET status = 'available', updated_at = ? WHERE id = ?", [now(), b.locker_id]);
      await record(b.locker_id, b.user_id, "reserve_expired");
    });
  }
}

/** อนุญาตให้เปิดตู้ได้ เจ้าของหรือคนที่อยู่หน้าตู้ต้องกดเปิดที่ตู้เอง */
export async function approve(booking: Row) {
  await run("UPDATE bookings SET failed_attempts = 0 WHERE id = ?", [booking.id]);
  // ยังไม่เคยใส่ของ จึงแค่ปลดล็อกให้กลับไปกด PIN ที่ตู้ใหม่
  if (booking.stage === "reserved") await setStage(booking.id, "reserved", RESERVE_MINUTES);
  else await setStage(booking.id, "approved", APPROVE_MINUTES);
  return { next: booking.stage === "reserved" ? "pin" : "open" };
}
