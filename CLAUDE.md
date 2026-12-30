# job2_kitikorn : Smart Locker

- Next.js ทั้งหน้าเว็บและ API อยู่ที่โฟลเดอร์นอกสุด (TypeScript, Tailwind) ฐานข้อมูล MySQL ขึ้น Vercel จาก `main` ด้วย Root Directory `./` ดูคำสั่งใน `README.md`
- ห้าม push ทับ `main` ให้ทำใน branch แล้วเปิด PR
- โครงสร้างโค้ดและตารางเทียบกับรุ่น Laravel อยู่ใน `docs/STRUCTURE.md` ย้ายหรือเพิ่มไฟล์แล้วให้อัปเดตด้วย
- API ทุกเส้นทางอยู่ใน `server/routes.ts` โครงตารางอยู่ใน `db/schema.sql` ไฟล์ใน server, db, scripts, tests ต้อง import แบบมี `.ts` เพราะ Node รันตรงๆ
- ล็อกอินด้วย Google หรืออีเมล+รหัสผ่าน (ผูกบัญชีด้วยอีเมล) อีเมลยืนยันและรีเซ็ตรหัสส่งผ่าน Brevo SMTP ถ้ายังไม่ตั้งค่า ลิงก์จะพิมพ์ใน terminal ของ `npm run dev`
- ฮาร์ดแวร์ ESP32 มีคนรับผิดชอบแยก อ่าน `docs/HARDWARE.md` ก่อนทำงานส่วนนั้น และอัปเดตไฟล์นี้เมื่อตกลง API หรือความคืบหน้าเปลี่ยน
- ไฟล์ `.env` มีรหัสลับ ห้ามส่งต่อหรือ commit
