// npm run user:admin -- someone@gmail.com : ตั้งผู้ใช้เป็นผู้ดูแล
import { closeDb, one, run } from "../server/db.ts";

const email = (process.argv[2] ?? "").toLowerCase();
const user = await one("SELECT id FROM users WHERE email = ?", [email]);
if (user) await run("UPDATE users SET role = 'admin' WHERE id = ?", [user.id]);
console.log(user ? `ตั้ง ${email} เป็นผู้ดูแลแล้ว` : "ไม่พบผู้ใช้ ให้สมัครหรือล็อกอินหนึ่งครั้งก่อน");
await closeDb();
