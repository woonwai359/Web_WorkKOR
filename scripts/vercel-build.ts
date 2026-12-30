// Vercel เรียกก่อน build: สร้างตารางให้เองเมื่อมี DATABASE_URL จะได้ไม่ต้องรัน db:setup เอง
import { createTables, seed } from "../db/setup.ts";
import { closeDb } from "../server/db.ts";
import { databaseProblem } from "../server/health.ts";

if (!process.env.DATABASE_URL) {
  console.warn("ยังไม่ได้ตั้ง DATABASE_URL: เว็บจะเปิดได้ แต่ล็อกอินและข้อมูลตู้ใช้ไม่ได้");
} else {
  try {
    await createTables();
    await seed();
    console.log("ฐานข้อมูลพร้อมแล้ว");
  } catch (e) {
    console.error(`สร้างตารางไม่สำเร็จ (${databaseProblem(e) ?? "error"}) ตรวจ DATABASE_URL แล้ว Redeploy`, (e as { code?: string }).code ?? "");
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
