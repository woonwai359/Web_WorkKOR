import { readFile } from "node:fs/promises";
import { now } from "../server/clock.ts";
import { one, query, run } from "../server/db.ts";
import { cellAt } from "../server/layout.ts";

// คอลัมน์ที่เพิ่มทีหลัง ฐานข้อมูลเดิมจะได้คอลัมน์นี้ตอน deploy
const ADDED = [
  ["locations", "shelves", "tinyint unsigned NOT NULL DEFAULT 1"],
  ["locations", "hidden", "tinyint(1) NOT NULL DEFAULT 0"],
  ["bookings", "stage", "varchar(10) NOT NULL DEFAULT 'stored'"],
  ["bookings", "stage_until", "datetime DEFAULT NULL"],
  ["lockers", "held_by", "bigint unsigned DEFAULT NULL"],
  ["lockers", "shelf", "tinyint unsigned DEFAULT NULL"],
  ["lockers", "slot", "tinyint unsigned DEFAULT NULL"],
  ["lockers", "has_item", "tinyint(1) DEFAULT NULL"],
  ["lockers", "seen_at", "datetime DEFAULT NULL"],
  ["lockers", "hidden", "tinyint(1) NOT NULL DEFAULT 0"],
] as const;

export async function createTables() {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  for (const statement of sql.replace(/--.*$/gm, "").split(";")) {
    if (statement.trim()) await query(statement);
  }

  const rows = await query("SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = DATABASE()");
  const have = new Set(rows.map((r) => `${r.t}.${r.c}`));
  for (const [table, column, type] of ADDED) {
    if (!have.has(`${table}.${column}`)) await query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }

  // ช่องเดิมที่ยังไม่มีตำแหน่ง วางเรียงตามลำดับ
  const count = new Map<number, number>();
  for (const l of await query("SELECT id, location_id FROM lockers WHERE shelf IS NULL ORDER BY id")) {
    const index = count.get(l.location_id) ?? 0;
    count.set(l.location_id, index + 1);
    const { shelf, slot } = cellAt(index);
    await run("UPDATE lockers SET shelf = ?, slot = ? WHERE id = ?", [shelf, slot, l.id]);
    await run("UPDATE locations SET shelves = GREATEST(shelves, ?) WHERE id = ?", [shelf, l.location_id]);
  }
  // ข้อมูลตัวอย่างรุ่นแรกมีช่องที่ขึ้นว่ามีคนใช้ทั้งที่ไม่มีใครฝาก
  await run("UPDATE lockers SET status = 'available' WHERE status IN ('occupied', 'reserved') AND id NOT IN (SELECT active_locker_id FROM bookings WHERE active_locker_id IS NOT NULL)");
}

/** เริ่มต้นด้วยตู้ 3 ช่องที่ตรงกับ Wokwi ใส่เฉพาะตอนที่ยังไม่มีจุดตั้งตู้ */
export async function seed(): Promise<boolean> {
  if (await one("SELECT id FROM locations LIMIT 1")) return false;
  const { insertId } = await run("INSERT INTO locations (name, address, created_at, updated_at) VALUES ('ตู้จาก Wokwi', 'แก้ชื่อและที่อยู่ได้ในหน้าผู้ดูแล', ?, ?)", [now(), now()]);
  for (const slot of [1, 2, 3]) await run("INSERT INTO lockers (location_id, number, shelf, slot, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?)", [insertId, `T${slot}`, slot, now(), now()]);
  return true;
}
