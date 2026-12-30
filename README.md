# job2_kitikorn : ตู้ล็อกเกอร์อัจฉริยะ

Next.js ทั้งหน้าเว็บและ API + MySQL ใช้ขึ้น Vercel ได้
โครงสร้างโค้ด และวิธีดูรุ่นเดิมที่ใช้ Laravel อยู่ใน `docs/STRUCTURE.md`

## ติดตั้งครั้งแรกในเครื่อง
ต้องมี Node.js 22.18 ขึ้นไป และ Docker Desktop (ใช้แค่ฐานข้อมูล)

1. คัดลอก `.env.example` เป็น `.env`
2. ตั้ง `DB_PASSWORD` ใส่รหัสเดียวกันใน `DATABASE_URL` และสร้าง `APP_KEY`
3. รัน

       docker compose up -d
       npm install
       npm run db:setup

## เปิดเว็บ
    docker compose up -d
    npm run dev

เปิด http://localhost:3000 ถ้าจะพรีเซนต์ให้ใช้ `npm run build` แล้ว `npm start` จะเร็วกว่า
อย่าใส่ `-v` ตอน `docker compose down` เพราะจะลบข้อมูล

## โหมดโชว์ (ไม่ต้องมีฐานข้อมูล)
ใส่ `NEXT_PUBLIC_DEMO=1` แล้ว build ใหม่ ใช้โชว์หน้าตาเท่านั้น ไม่มีล็อกอิน Google
- ข้อมูลอยู่ใน localStorage ของเบราว์เซอร์แต่ละเครื่อง ไม่แชร์กัน และต่อ ESP32 ไม่ได้
- หน้าเข้าสู่ระบบมีปุ่มบัญชีทดลอง 3 แบบ และหน้าสแกนมีปุ่มข้าม ปุ่ม "เริ่มใหม่" มุมขวาล่างใช้ล้างข้อมูล

## ขึ้น Vercel
Root Directory เป็น `./` และ Framework เป็น Next.js

1. **ฐานข้อมูล:** สมัคร TiDB Cloud สร้าง Starter แบบ MySQL เขต Singapore กด Connect สร้างรหัสผ่าน ได้ค่าแบบ `mysql://ผู้ใช้:รหัส@โฮสต์:4000/test`
2. **Google:** ที่ Google Cloud Console สร้างโปรเจกต์ ตั้งหน้า consent แบบ External แล้วสร้าง OAuth client แบบ Web application ใส่ Authorized redirect URI ให้ตรงทุกตัวอักษร
   - `https://web-work-kor.vercel.app/api/auth/google/callback`
   - `http://localhost:3000/api/auth/google/callback` (ลองในเครื่อง)
   - กด Publish app ให้พ้นสถานะ Testing ไม่งั้นเข้าได้เฉพาะ Test users
3. **Vercel:** Settings > Environment Variables ใส่ `DATABASE_URL`, `APP_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAIL` (วิธีสร้าง `APP_KEY` อยู่ใน `.env.example`)
4. **Redeploy** ตารางและข้อมูลตัวอย่างจะถูกสร้างให้เอง
5. เปิด `/api/health` ทุกบรรทัดที่ใช้ต้องเป็น `ok: true` แล้วเข้าสู่ระบบด้วย Google (ครั้งแรกให้เลือกสมัครสมาชิกและติ๊กยอมรับเงื่อนไข)

## ส่งอีเมลจริง (ยืนยันอีเมล / ลืมรหัสผ่าน)
ในเครื่อง ถ้ายังไม่ตั้งค่า เนื้อหาอีเมลจะพิมพ์ใน terminal ที่รัน `npm run dev`
ส่งจริงใช้ Gmail SMTP (ควรใช้บัญชี Gmail แยกสำหรับงานนี้)
1. เปิดยืนยันตัวตน 2 ชั้นที่ https://myaccount.google.com/security
2. สร้างรหัสที่ https://myaccount.google.com/apppasswords ได้รหัส 16 ตัว
3. ใส่ `MAIL_USERNAME` เป็น Gmail นั้น และ `MAIL_PASSWORD` เป็นรหัส 16 ตัว แล้ว Redeploy

เปลี่ยนไปใช้เจ้าอื่นได้ด้วย `MAIL_HOST`, `MAIL_PORT` และ `MAIL_FROM_ADDRESS`

## กฎการยืนยันตอนรับของ
1. PIN หรือใบหน้าผิดรวมครบ 5 ครั้ง ต้องยืนยันทางอีเมล
2. สแกนหน้าไม่ผ่านหรือเปิดกล้องไม่ได้ กดยืนยันทางอีเมลได้เลย (PIN ต้องถูก)
3. รหัสใช้ได้ 15 นาที
4. กรอกรหัสถูก ตู้เปิด
5. กรอกรหัสผิดครบ 5 ครั้ง (นับรวมแม้ขอรหัสใหม่) ล็อกจนกว่าผู้ดูแลจะเปิดที่ /admin/lockers

คนมารับแทนใช้กฎเดิม: PIN ผิด 3 ครั้ง ล็อกช่อง 5 นาที

## ผู้ดูแลระบบและตู้
- ใส่อีเมลใน `ADMIN_EMAIL` แล้วล็อกอิน หรือรัน `npm run user:admin -- อีเมล@gmail.com` (ฐานบนคลาวด์ให้ตั้ง `$env:DATABASE_URL` ก่อนเหมือนด้านบน)
- แอดมินแก้ชื่อจุดตั้งตู้ เพิ่มหรือลบช่อง และดูประวัติได้ที่ /admin
- API ของ ESP32 ดู `docs/HARDWARE.md`

## ทดสอบ
    docker compose --profile test up -d --wait db_test
    npm test
    npm run typecheck
