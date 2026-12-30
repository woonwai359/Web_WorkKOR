# job2_kitikorn : ตู้ล็อกเกอร์อัจฉริยะ

Next.js (frontend/) + Laravel (backend/) + MySQL รันด้วย Docker

## ติดตั้งครั้งแรก (หลังโคลน)
1. ติดตั้งและเปิด Docker Desktop
2. คัดลอก `.env.example` เป็น `.env` แล้วตั้ง `DB_PASSWORD` เป็นรหัสอะไรก็ได้
3. `docker compose up -d` รอบแรกใช้เวลาหลายนาที ระบบจะสร้าง `backend/.env` และ APP_KEY ให้เอง

## เปิด / ปิด
    docker compose up -d
    docker compose stop

เปิดเว็บที่ http://localhost:3000

## โหมดรันเร็ว (ใช้ตอนพรีเซนต์)
    docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

รอ build ให้เสร็จก่อนเข้าเว็บ แก้โค้ดหน้าเว็บแล้วต้องรัน `docker compose -f docker-compose.yml -f docker-compose.prod.yml restart frontend`
กลับโหมดพัฒนาด้วย `docker compose up -d` ข้อมูลในฐานข้อมูลเป็นชุดเดียวกัน อย่าใส่ `-v` ตอน `docker compose down` เพราะจะลบข้อมูล

## ตั้งค่าล็อกอิน Google
1. Google Cloud Console > APIs & Services > Credentials > Create OAuth client ID (Web application)
2. Authorized redirect URI: http://localhost:3000/api/auth/google/callback
3. ใส่ GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET ใน backend/.env
4. docker compose restart backend

ถ้าหน้า consent ยังเป็น Testing ต้องเพิ่มอีเมลที่จะใช้ล็อกอินใน Test users

## ส่งอีเมลจริง (ยืนยันอีเมล / ลืมรหัสผ่าน)
ค่าเริ่มต้น `MAIL_MAILER=log` อีเมลไม่ถูกส่ง ลิงก์อยู่ใน `backend/storage/logs/laravel.log`
ส่งจริง: สมัคร Brevo, ยืนยันอีเมลผู้ส่ง, สร้าง SMTP key แล้วแก้ใน `backend/.env`

    MAIL_MAILER=smtp
    MAIL_HOST=smtp-relay.brevo.com
    MAIL_PORT=587
    MAIL_USERNAME=(SMTP login จาก Brevo)
    MAIL_PASSWORD=(SMTP key)
    MAIL_FROM_ADDRESS=(อีเมลผู้ส่งที่ยืนยันแล้ว)

แล้วรัน `docker compose restart backend`

## ผู้ดูแลระบบและตู้
- ให้ล็อกอินด้วย Google หนึ่งครั้ง แล้วรัน `docker compose exec backend php artisan user:admin อีเมล@gmail.com`
- แอดมินแก้ชื่อจุดตั้งตู้ เพิ่มหรือลบช่อง และดูประวัติได้ที่ /admin
- API ของ ESP32 ดู `docs/HARDWARE.md`

## ทดสอบ
    docker compose exec backend php artisan test
    docker compose exec frontend npm run typecheck
