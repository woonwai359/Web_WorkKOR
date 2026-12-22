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

## ตั้งค่าล็อกอิน Google
1. Google Cloud Console > APIs & Services > Credentials > Create OAuth client ID (Web application)
2. Authorized redirect URI: http://localhost:3000/api/auth/google/callback
3. ใส่ GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET ใน backend/.env
4. docker compose restart backend

ถ้าหน้า consent ยังเป็น Testing ต้องเพิ่มอีเมลที่จะใช้ล็อกอินใน Test users

## ทดสอบ
    docker compose exec backend php artisan test
    docker compose exec frontend npm run typecheck
