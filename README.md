# job2_kitikorn : ตู้ล็อกเกอร์อัจฉริยะ

Next.js ทั้งหน้าเว็บและ API (frontend/) + MySQL ใช้ขึ้น Vercel ได้
รุ่นเดิมที่ใช้ Laravel อยู่ใน branch `main`

## ติดตั้งครั้งแรกในเครื่อง
ต้องมี Node.js 22.18 ขึ้นไป และ Docker Desktop (ใช้แค่ฐานข้อมูล)

1. คัดลอก `.env.example` เป็น `.env` แล้วตั้ง `DB_PASSWORD`
2. คัดลอก `frontend/.env.example` เป็น `frontend/.env.local` แล้วใส่รหัสเดียวกันใน `DATABASE_URL` และสร้าง `APP_KEY`
3. รัน

       docker compose up -d
       cd frontend
       npm install
       npm run db:setup

## เปิดเว็บ
    docker compose up -d
    cd frontend
    npm run dev

เปิด http://localhost:3000 ถ้าจะพรีเซนต์ให้ใช้ `npm run build` แล้ว `npm start` จะเร็วกว่า
อย่าใส่ `-v` ตอน `docker compose down` เพราะจะลบข้อมูล

## ขึ้น Vercel
Vercel ไม่มีฐานข้อมูล MySQL ในตัว ต้องสมัคร MySQL บนคลาวด์แยก (เลือกเขตสิงคโปร์ เพราะ `vercel.json` ตั้งให้เว็บรันที่ `sin1`)

1. สร้างฐานข้อมูล แล้วสร้างตารางจากเครื่องเรา (PowerShell)

       cd frontend
       $env:DATABASE_URL = "mysql://ผู้ใช้:รหัส@โฮสต์:พอร์ต/ชื่อฐานข้อมูล"
       npm run db:setup
       Remove-Item Env:DATABASE_URL

2. ใน Vercel: Add New > Project เลือก repo นี้ ตั้ง **Root Directory เป็น `frontend`**
3. Settings > Environments > Production ตั้ง Branch Tracking เป็น branch นี้ (ค่าเริ่มต้นคือ `main` ซึ่งเป็นรุ่น Laravel)
4. ใส่ Environment Variables ตาม `frontend/.env.example`
   - `APP_KEY` สร้างใหม่สำหรับเว็บจริง และเก็บสำรองไว้ ถ้าหายหรือเปลี่ยน ข้อมูลใบหน้าเดิมจะอ่านไม่ได้
   - `APP_URL` คือที่อยู่เว็บจริง ไม่มี `/` ปิดท้าย
   - ต้องใส่ `MAIL_*` ไม่งั้นคนที่สมัครด้วยอีเมลจะไม่ได้ลิงก์ยืนยัน และใช้ตู้ไม่ได้
5. Deploy

## ตั้งค่าล็อกอิน Google
1. Google Cloud Console > APIs & Services > Credentials > Create OAuth client ID (Web application)
2. Authorized redirect URI: `http://localhost:3000/api/auth/google/callback` และ `https://(เว็บจริง)/api/auth/google/callback`
3. ใส่ `GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET` แล้วเปิดเว็บใหม่ (บน Vercel ต้อง Redeploy)

ถ้าหน้า consent ยังเป็น Testing ต้องเพิ่มอีเมลที่จะใช้ล็อกอินใน Test users

## ส่งอีเมลจริง (ยืนยันอีเมล / ลืมรหัสผ่าน)
ในเครื่อง ถ้ายังไม่ตั้งค่า เนื้อหาอีเมลจะพิมพ์ใน terminal ที่รัน `npm run dev`
ส่งจริง: สมัคร Brevo, ยืนยันอีเมลผู้ส่ง, สร้าง SMTP key แล้วใส่ `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`

## ผู้ดูแลระบบและตู้
- ให้ล็อกอินหนึ่งครั้ง แล้วรัน `npm run user:admin -- อีเมล@gmail.com` ใน `frontend/` (ฐานบนคลาวด์ให้ตั้ง `$env:DATABASE_URL` ก่อนเหมือนด้านบน)
- แอดมินแก้ชื่อจุดตั้งตู้ เพิ่มหรือลบช่อง และดูประวัติได้ที่ /admin
- API ของ ESP32 ดู `docs/HARDWARE.md`

## ทดสอบ
    docker compose --profile test up -d --wait db_test
    cd frontend
    npm test
    npm run typecheck
