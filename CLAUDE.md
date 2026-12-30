# job2_kitikorn : Smart Locker

- branch นี้: `frontend/` เป็น Next.js ทั้งหน้าเว็บและ API (TypeScript, Tailwind) ฐานข้อมูล MySQL ขึ้น Vercel โดยตั้ง Root Directory เป็น `frontend` ดูคำสั่งใน `README.md` ส่วนรุ่น Laravel อยู่ใน `main` ห้าม push ทับ
- API ทุกเส้นทางอยู่ใน `frontend/server/routes.ts` โครงตารางอยู่ใน `frontend/db/schema.sql` ไฟล์ใน server, db, scripts, tests ต้อง import แบบมี `.ts` เพราะ Node รันตรงๆ
- ล็อกอินด้วย Google หรืออีเมล+รหัสผ่าน (ผูกบัญชีด้วยอีเมล) อีเมลยืนยันและรีเซ็ตรหัสส่งผ่าน Brevo SMTP ถ้ายังไม่ตั้งค่า ลิงก์จะพิมพ์ใน terminal ของ `npm run dev`
- ฮาร์ดแวร์ ESP32 มีคนรับผิดชอบแยก อ่าน `docs/HARDWARE.md` ก่อนทำงานส่วนนั้น และอัปเดตไฟล์นี้เมื่อตกลง API หรือความคืบหน้าเปลี่ยน
- ไฟล์ `.env` และ `.env.local` มีรหัสลับ ห้ามส่งต่อหรือ commit
