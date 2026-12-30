import { readFile } from "node:fs/promises";
import { now } from "../server/clock.ts";
import { one, query, run } from "../server/db.ts";

export async function createTables() {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  for (const statement of sql.replace(/--.*$/gm, "").split(";")) {
    if (statement.trim()) await query(statement);
  }
}

/** ข้อมูลตัวอย่างสำหรับสาธิต ใส่เฉพาะตอนที่ยังไม่มีจุดตั้งตู้ */
export async function seed(): Promise<boolean> {
  if (await one("SELECT id FROM locations LIMIT 1")) return false;
  const demo: Record<number, string> = { 2: "occupied", 3: "reserved", 7: "out_of_service" };
  const samples = [
    ["จุดตั้งตู้ตัวอย่าง A", "อาคารตัวอย่าง ชั้น 1", "A", 8],
    ["จุดตั้งตู้ตัวอย่าง B", "โรงอาหารตัวอย่าง", "B", 4],
  ] as const;
  for (const [name, address, prefix, count] of samples) {
    const { insertId } = await run("INSERT INTO locations (name, address, created_at, updated_at) VALUES (?, ?, ?, ?)", [name, address, now(), now()]);
    for (let i = 1; i <= count; i++) {
      await run("INSERT INTO lockers (location_id, number, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", [insertId, `${prefix}${i}`, demo[i] ?? "available", now(), now()]);
    }
  }
  return true;
}
