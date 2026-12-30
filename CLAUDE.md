# job2_kitikorn : Smart Locker

- เว็บ: `frontend/` (Next.js, TypeScript, Tailwind) และ `backend/` (Laravel) ฐานข้อมูล MySQL รันด้วย Docker ดูคำสั่งใน `README.md`
- ล็อกอินด้วย Google หรืออีเมล+รหัสผ่าน (ผูกบัญชีด้วยอีเมล) อีเมลยืนยันและรีเซ็ตรหัสส่งผ่าน Brevo SMTP ถ้ายังไม่ตั้งค่า ลิงก์จะอยู่ใน backend/storage/logs/laravel.log
- ฮาร์ดแวร์ ESP32 มีคนรับผิดชอบแยก อ่าน `docs/HARDWARE.md` ก่อนทำงานส่วนนั้น และอัปเดตไฟล์นี้เมื่อตกลง API หรือความคืบหน้าเปลี่ยน
- ไฟล์ `.env` มีรหัสลับ ห้ามส่งต่อหรือ commit
