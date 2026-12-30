import { now } from "./clock.ts";
import { query, run, transaction, type Row } from "./db.ts";
import { HttpError, type AuthContext } from "./http.ts";
import * as v from "./validate.ts";

/** ช่องต่อชั้น และจำนวนชั้นมากสุดของแต่ละจุด */
export const SLOTS = 4;
export const MAX_SHELVES = 6;

export const cellAt = (index: number) => ({ shelf: Math.floor(index / SLOTS) + 1, slot: (index % SLOTS) + 1 });

/** ตำแหน่งว่างแรกของจุดนั้น เพิ่มชั้นให้ถ้าเต็ม */
export async function freeCell(locationId: number) {
  const taken = new Set((await query("SELECT shelf, slot FROM lockers WHERE location_id = ? AND hidden = 0", [locationId])).map((l) => `${l.shelf}:${l.slot}`));
  for (let i = 0; i < SLOTS * MAX_SHELVES; i++) {
    const cell = cellAt(i);
    if (taken.has(`${cell.shelf}:${cell.slot}`)) continue;
    await run("UPDATE locations SET shelves = GREATEST(shelves, ?) WHERE id = ?", [cell.shelf, locationId]);
    return cell;
  }
  throw new HttpError(409, `จุดนี้เต็มแล้ว (${MAX_SHELVES} ชั้น ชั้นละ ${SLOTS} ช่อง)`);
}

const list = (value: unknown) => (Array.isArray(value) && value.length <= 200 ? (value as Record<string, unknown>[]) : []);

/** ย้ายช่องไปชั้นหรือจุดอื่น และเพิ่มลดชั้น ตรวจผลรวมทั้งหมดก่อนบันทึก */
export async function saveLayout({ body }: AuthContext) {
  const moves = list(body.lockers).map((m) => ({ id: v.integer(m, "id", "ช่อง"), location: v.integer(m, "location_id", "จุดตั้งตู้"), shelf: v.integer(m, "shelf", "ชั้น", 1, MAX_SHELVES), slot: v.integer(m, "slot", "ตำแหน่ง", 1, SLOTS) }));
  const shelves = list(body.locations).map((l) => ({ id: v.integer(l, "id", "จุดตั้งตู้"), shelves: v.integer(l, "shelves", "จำนวนชั้น", 1, MAX_SHELVES) }));

  return transaction(async () => {
    for (const l of shelves) await run("UPDATE locations SET shelves = ?, updated_at = ? WHERE id = ? AND hidden = 0", [l.shelves, now(), l.id]);
    const places = new Set((await query("SELECT id FROM locations WHERE hidden = 0")).map((p) => p.id));
    if (moves.some((m) => !places.has(m.location))) throw new HttpError(422, "ไม่พบจุดตั้งตู้ปลายทาง");
    for (const m of moves) await run("UPDATE lockers SET location_id = ?, shelf = ?, slot = ?, updated_at = ? WHERE id = ? AND hidden = 0", [m.location, m.shelf, m.slot, now(), m.id]);

    const rows: Row[] = await query("SELECT l.location_id, l.shelf, l.slot, p.shelves FROM lockers l JOIN locations p ON p.id = l.location_id WHERE l.hidden = 0 FOR UPDATE");
    if (new Set(rows.map((r) => `${r.location_id}:${r.shelf}:${r.slot}`)).size !== rows.length) throw new HttpError(422, "มีช่องซ้อนกันอยู่ กรุณาลองใหม่");
    if (rows.some((r) => r.shelf > r.shelves)) throw new HttpError(422, "ย้ายช่องออกจากชั้นนี้ก่อน แล้วค่อยลดชั้น");
    return { ok: true };
  });
}
