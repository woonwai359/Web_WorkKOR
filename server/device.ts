import { get, put } from "./cache.ts";
import { fromNow, MINUTE, now, SECOND } from "./clock.ts";
import { one, query, run, transaction } from "./db.ts";
import { HttpError, type Context } from "./http.ts";
import { lights, raiseAlert, record, resolveAlerts } from "./lockers.ts";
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
  const [colors, lockers] = await Promise.all([lights(), query("SELECT id, number FROM lockers ORDER BY id")]);
  // green | red | blue | yellow | alarm (แดงกะพริบ + เสียง) | off
  return { open, lights: Object.fromEntries(lockers.map((l) => [l.number, colors.get(l.id)])) };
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
    const commanded = locker.commanded_at !== null && locker.commanded_at > fromNow(-2 * MINUTE);
    await run("UPDATE lockers SET door_closed = ?, weight_grams = ?, updated_at = ? WHERE id = ?", [closed, weight, now(), locker.id]);

    if (closed) await resolveAlerts(locker.id, ["ประตูปิดไม่สนิท"]);

    if (tamper || (!closed && !commanded)) await raiseAlert(locker.id, owner, "urgent", "ตู้ถูกเปิดหรืองัดโดยไม่มีคำสั่ง");
    else if (!closed && locker.commanded_at < fromNow(-30 * SECOND)) await raiseAlert(locker.id, owner, "warning", "ประตูปิดไม่สนิท");

    if (closed && booking) {
      if (booking.weight_in_grams === null && weight > 20) {
        booking.weight_in_grams = weight;
        await run("UPDATE bookings SET weight_in_grams = ?, updated_at = ? WHERE id = ?", [weight, now(), booking.id]);
      }
      if (booking.weight_in_grams === null) await raiseAlert(locker.id, owner, "warning", "ปิดประตูแล้วแต่ไม่พบของในตู้");
      else if (weight < booking.weight_in_grams - 50 && !commanded) await raiseAlert(locker.id, owner, "urgent", "น้ำหนักหายโดยไม่มีการเปิดตู้");

      const previous = await one("SELECT data FROM events WHERE locker_id = ? AND type = 'weight' AND JSON_EXTRACT(data, '$.booking_id') = ? ORDER BY id DESC LIMIT 1", [locker.id, booking.id]);
      if (!previous || Math.abs(previous.data.grams - weight) >= 10) await record(locker.id, null, "weight", { booking_id: booking.id, grams: weight });
    } else if (closed && weight > 50) {
      const last = await one("SELECT user_id FROM bookings WHERE locker_id = ? ORDER BY id DESC LIMIT 1", [locker.id]);
      await raiseAlert(locker.id, last?.user_id ?? null, "warning", "อาจมีของลืมไว้ในตู้");
    }
    return { ok: true };
  });
}
