# โครงสร้างโค้ด

รุ่น Laravel ถูกแทนที่ด้วยรุ่น Next.js เมื่อ 30 ธ.ค. 2569 (PR #1) และย้ายจาก `frontend/` มาไว้โฟลเดอร์นอกสุดหลังจากนั้น

- **รุ่น Laravel:** commit `aaa62cb` เป็นตัวสุดท้ายของ `main` ก่อน merge
- **รุ่น Next.js:** เริ่มที่ commit `3a2ae18`

ดูไฟล์รุ่น Laravel ได้ตลอดจากประวัติ git เช่น `git show aaa62cb:backend/routes/web.php`
หรือเปิดทั้งชุดในโฟลเดอร์แยก: `git worktree add ../WorkKOR-laravel aaa62cb`

## ภาพรวม

| | รุ่น Laravel | รุ่น Next.js |
|---|---|---|
| หน้าเว็บ | Next.js | Next.js (หน้าเดิม) |
| API | Laravel แยก container, Next.js ส่งต่อ `/api` ให้ | อยู่ใน Next.js |
| ฐานข้อมูล | MySQL ใน Docker | MySQL ใน Docker ตอนพัฒนา, บนคลาวด์ตอนขึ้นจริง |
| ค่าลับ | `.env`, `backend/.env` | `.env` |

## รุ่น Next.js (ปัจจุบัน)

```
(โฟลเดอร์นอกสุด)
  app/                  หน้าเว็บ
    page.tsx            หน้าแรก สถานะตู้
    login/ register/    เข้าสู่ระบบ และลงทะเบียนใบหน้า
    deposit/ retrieve/  ฝากของ และรับของ
    pickup/             มารับของแทนเจ้าของ
    forgot-pin/         ตั้ง PIN ใหม่ด้วยใบหน้า
    my/ me/             ตู้ของฉัน และบัญชีของฉัน
    qr/                 QR code เข้าเว็บ
    admin/              ผู้ดูแล: ภาพรวม แจ้งเตือน ประวัติ จุดตั้งตู้ ช่อง ผู้ใช้
    _components/        ชิ้นส่วนที่ใช้ร่วมกัน (api.ts เรียก API, live.ts เรียลไทม์, Bell.tsx กระดิ่ง, stage.tsx การ์ดบอกขั้นตอน, FaceScan.tsx สแกนหน้า)
    robots.ts sitemap.ts ให้ Google เก็บข้อมูลเว็บ
    api/[...path]/      รับทุกคำขอ /api แล้วส่งให้ server/routes.ts
  server/               โค้ดฝั่งเซิร์ฟเวอร์
    routes.ts           รายการ API ทั้งหมด สิทธิ์ และการจำกัดความถี่ (เริ่มอ่านที่นี่)
    account.ts          สมัคร ล็อกอิน รหัสผ่าน โปรไฟล์ ใบหน้า
    google.ts           ล็อกอินด้วย Google
    health.ts           เช็คว่าฐานข้อมูล Google อีเมล พร้อมไหม (/api/health)
    stage.ts            ขั้นตอนของการฝาก: จอง → ฝากไว้ → รอสแกน → อนุมัติ → หยิบของ
    booking.ts          ฝาก รับ PIN และการอนุญาตให้คนอื่นรับแทน
    admin.ts            งานของผู้ดูแล และรายการจุดตั้งตู้ของหน้าแรก
    device.ts           API ของตู้ ESP32 และการรับสถานะจริงจากบอร์ด
    layout.ts           ตำแหน่งช่อง (ชั้น/ตำแหน่ง) และการย้าย
    lockers.ts          กฎสีไฟ แจ้งเตือน ประวัติ และการปิดการจอง
    session.ts          session และ cookie
    cache.ts            OTP และตัวนับความถี่ (เก็บในตาราง cache)
    secret.ts           เข้ารหัสใบหน้า hash รหัสผ่าน เทียบใบหน้า
    mail.ts             ส่งอีเมล
    db.ts               เชื่อมต่อ MySQL และ transaction
    validate.ts         ตรวจข้อมูลที่ส่งเข้ามา
    http.ts clock.ts env.ts   ตัวช่วยเล็กๆ
  db/                   schema.sql โครงตาราง, setup.ts สร้างตารางและข้อมูลตัวอย่าง
  scripts/              db-setup.ts, user-admin.ts, vercel-build.ts (สร้างตารางตอน deploy)
  tests/                เทสต์ API กับ MySQL จริง
  public/models/        โมเดลจดจำใบหน้า
  docs/                 HARDWARE.md, STRUCTURE.md
  firmware/wokwi/       วงจรและโค้ดจำลองบน Wokwi สั่งงานผ่านเว็บ
  firmware/smart_locker/ โค้ดบอร์ด ESP32 จริง (ยังไม่ใช้)
  docker-compose.yml    MySQL และ MySQL สำหรับเทสต์
```

ลำดับการทำงาน: หน้าเว็บ → `app/_components/api.ts` → `/api/...` → `server/routes.ts` (ตรวจที่มา, session, สิทธิ์, ความถี่) → ฟังก์ชันใน `server/` → MySQL

## รุ่น Laravel ย้ายไปไหน

| รุ่น Laravel | รุ่น Next.js |
|---|---|
| `backend/routes/web.php`, `backend/bootstrap/app.php` | `server/routes.ts` |
| `backend/app/Http/Controllers/AccountController.php` | `server/account.ts` |
| `backend/app/Http/Controllers/ProfileController.php` | `server/account.ts` |
| `backend/app/Http/Controllers/FaceController.php` | `server/account.ts` |
| `backend/app/Http/Controllers/GoogleAuthController.php` | `server/google.ts` |
| `backend/app/Http/Controllers/BookingController.php` | `server/booking.ts` |
| `backend/app/Http/Controllers/AdminController.php` | `server/admin.ts` |
| `backend/app/Http/Controllers/DeviceController.php` | `server/device.ts` |
| `backend/app/Models/Locker.php`, `Alert.php`, `Event.php`, `Booking.php`, `Approval.php` | `server/lockers.ts` |
| `backend/app/Models/User.php` | `server/secret.ts` (เทียบใบหน้า) |
| `backend/app/Support/Otp.php` | `server/cache.ts` |
| `backend/app/Notifications/OtpCode.php`, `backend/app/Providers/AppServiceProvider.php` | `server/account.ts`, `server/mail.ts` |
| `backend/database/migrations/` | `db/schema.sql` |
| `backend/database/seeders/DatabaseSeeder.php` | `db/setup.ts` |
| `backend/routes/console.php` (`user:admin`) | `scripts/user-admin.ts` |
| `backend/tests/Feature/` | `tests/` |
| `docker/php.Dockerfile`, `docker-compose.prod.yml` | ไม่ใช้แล้ว |
| `docker/device-gateway.conf`, `docker-compose.hardware.yml` (พอร์ต 8080) | `npm run dev:lan` (พอร์ต 3000) |

## ตารางในฐานข้อมูล

| ตาราง | เก็บอะไร |
|---|---|
| `users` | บัญชี สิทธิ์ และข้อมูลใบหน้าที่เข้ารหัสด้วย `APP_KEY` |
| `locations`, `lockers` | จุดตั้งตู้ และช่อง (สถานะ ประตู น้ำหนัก คำสั่งเปิด) |
| `bookings` | การฝาก `active_user_id` และ `active_locker_id` เป็น unique จึงฝากได้คนละ 1 ช่อง ช่องละ 1 คน |
| `approvals` | คำขอรับของแทน |
| `events`, `alerts` | ประวัติ และแจ้งเตือน |
| `sessions`, `cache` | การล็อกอิน, OTP และตัวนับความถี่ |

ทั้งสองรุ่นใช้โครงตารางเดียวกัน ฐานข้อมูลจึงใช้ร่วมกันได้ถ้า `APP_KEY` ตรงกัน แต่ผู้ใช้ต้องล็อกอินใหม่เมื่อสลับรุ่น
