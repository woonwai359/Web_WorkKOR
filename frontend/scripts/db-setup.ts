// npm run db:setup : สร้างตารางและข้อมูลตัวอย่าง รันซ้ำได้
import { createTables, seed } from "../db/setup.ts";
import { closeDb } from "../server/db.ts";

await createTables();
console.log((await seed()) ? "สร้างตารางและใส่ข้อมูลตัวอย่างแล้ว" : "ตารางพร้อมแล้ว มีข้อมูลอยู่ก่อนจึงไม่ใส่ข้อมูลตัวอย่าง");
await closeDb();
