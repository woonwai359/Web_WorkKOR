-- โครงตารางเดียวกับที่ Laravel (branch main) สร้างไว้ ฐานข้อมูลเดิมจึงใช้ต่อได้
-- รันซ้ำได้ด้วย npm run db:setup (บน Vercel รันเองทุกครั้งที่ deploy)
-- AUTO_ID_CACHE ทำให้ id เรียงตามเวลาบน TiDB ส่วน MySQL มองเป็นคอมเมนต์

CREATE TABLE IF NOT EXISTS users (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name varchar(255) NOT NULL,
  email varchar(255) NOT NULL,
  google_id varchar(255) DEFAULT NULL,
  avatar varchar(2048) DEFAULT NULL,
  role varchar(20) NOT NULL DEFAULT 'user',
  remember_token varchar(100) DEFAULT NULL,
  created_at timestamp NULL DEFAULT NULL,
  updated_at timestamp NULL DEFAULT NULL,
  face_descriptor text, -- เข้ารหัสด้วย APP_KEY
  face_consented_at datetime DEFAULT NULL,
  terms_accepted_at datetime DEFAULT NULL,
  password varchar(255) DEFAULT NULL,
  email_verified_at datetime DEFAULT NULL,
  phone varchar(20) DEFAULT NULL,
  UNIQUE KEY users_email_unique (email),
  UNIQUE KEY users_google_id_unique (google_id)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS sessions (
  id varchar(255) NOT NULL PRIMARY KEY,
  user_id bigint unsigned DEFAULT NULL,
  ip_address varchar(45) DEFAULT NULL,
  user_agent text,
  payload longtext NOT NULL,
  last_activity int NOT NULL,
  KEY sessions_user_id_index (user_id),
  KEY sessions_last_activity_index (last_activity)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- OTP, การจำกัดความถี่ และเวลาที่ตู้ติดต่อล่าสุด
CREATE TABLE IF NOT EXISTS cache (
  `key` varchar(255) NOT NULL PRIMARY KEY,
  value mediumtext NOT NULL,
  expiration bigint NOT NULL,
  KEY cache_expiration_index (expiration)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS locations (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name varchar(255) NOT NULL,
  address varchar(255) NOT NULL,
  latitude decimal(10,7) DEFAULT NULL,
  longitude decimal(10,7) DEFAULT NULL,
  price_per_hour int unsigned NOT NULL DEFAULT 0,
  shelves tinyint unsigned NOT NULL DEFAULT 1, -- จำนวนชั้น
  hidden tinyint(1) NOT NULL DEFAULT 0, -- ลบแล้วแต่ยังมีประวัติ
  created_at timestamp NULL DEFAULT NULL,
  updated_at timestamp NULL DEFAULT NULL,
  UNIQUE KEY locations_name_unique (name)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS lockers (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  location_id bigint unsigned NOT NULL,
  number varchar(10) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'available', -- available | reserved | occupied | out_of_service
  created_at timestamp NULL DEFAULT NULL,
  updated_at timestamp NULL DEFAULT NULL,
  open_requested_at datetime DEFAULT NULL, -- คำสั่งเปิดที่ตู้ยังไม่ได้รับ
  commanded_at datetime DEFAULT NULL, -- สั่งเปิดครั้งล่าสุด ใช้แยกการเปิดปกติกับการงัด
  door_closed tinyint(1) DEFAULT NULL,
  weight_grams int DEFAULT NULL,
  verifying_until datetime DEFAULT NULL,
  held_by bigint unsigned DEFAULT NULL, -- ผู้ใช้ที่กำลังเลือกช่องนี้บนเว็บ ถึง verifying_until
  shelf tinyint unsigned DEFAULT NULL, -- ตำแหน่งในตู้ นับจาก 1
  slot tinyint unsigned DEFAULT NULL,
  has_item tinyint(1) DEFAULT NULL, -- เซนเซอร์มีของ จากบอร์ด
  seen_at datetime DEFAULT NULL, -- บอร์ดส่งสถานะล่าสุดเมื่อ
  hidden tinyint(1) NOT NULL DEFAULT 0,
  UNIQUE KEY lockers_location_id_number_unique (location_id, number),
  CONSTRAINT lockers_location_id_foreign FOREIGN KEY (location_id) REFERENCES locations (id) ON DELETE CASCADE
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS bookings (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id bigint unsigned NOT NULL,
  locker_id bigint unsigned NOT NULL,
  -- ใส่ค่าเฉพาะตอนการจองยังใช้งานอยู่ unique จึงบังคับ "คนละ 1 ช่อง" และ "ช่องละ 1 คน"
  active_user_id bigint unsigned DEFAULT NULL,
  active_locker_id bigint unsigned DEFAULT NULL,
  pin_hash varchar(255) NOT NULL,
  amount int unsigned NOT NULL DEFAULT 0,
  weight_in_grams int unsigned DEFAULT NULL,
  weight_out_grams int unsigned DEFAULT NULL,
  started_at datetime NOT NULL,
  expires_at datetime NOT NULL,
  ended_at datetime DEFAULT NULL,
  created_at timestamp NULL DEFAULT NULL,
  updated_at timestamp NULL DEFAULT NULL,
  failed_attempts tinyint unsigned NOT NULL DEFAULT 0,
  locked_until datetime DEFAULT NULL,
  stage varchar(10) NOT NULL DEFAULT 'stored', -- reserved | stored | requested | approved | leaving ดู server/stage.ts
  stage_until datetime DEFAULT NULL,
  UNIQUE KEY bookings_active_user_id_unique (active_user_id),
  UNIQUE KEY bookings_active_locker_id_unique (active_locker_id),
  CONSTRAINT bookings_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT bookings_locker_id_foreign FOREIGN KEY (locker_id) REFERENCES lockers (id)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS approvals (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id bigint unsigned NOT NULL,
  requester_id bigint unsigned NOT NULL,
  photo longtext, -- ลบทิ้งทันทีที่เจ้าของตัดสินใจ
  status varchar(10) NOT NULL DEFAULT 'pending', -- pending | allowed | denied
  created_at timestamp NULL DEFAULT NULL,
  updated_at timestamp NULL DEFAULT NULL,
  CONSTRAINT approvals_booking_id_foreign FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT approvals_requester_id_foreign FOREIGN KEY (requester_id) REFERENCES users (id)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS events (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  locker_id bigint unsigned NOT NULL,
  user_id bigint unsigned DEFAULT NULL,
  type varchar(50) NOT NULL,
  data json DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY events_type_index (type),
  CONSTRAINT events_locker_id_foreign FOREIGN KEY (locker_id) REFERENCES lockers (id),
  CONSTRAINT events_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS alerts (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  locker_id bigint unsigned NOT NULL,
  user_id bigint unsigned DEFAULT NULL,
  level varchar(10) NOT NULL, -- urgent | warning
  message varchar(255) NOT NULL,
  acknowledged_at datetime DEFAULT NULL,
  resolved_at datetime DEFAULT NULL,
  created_at timestamp NULL DEFAULT NULL,
  updated_at timestamp NULL DEFAULT NULL,
  CONSTRAINT alerts_locker_id_foreign FOREIGN KEY (locker_id) REFERENCES lockers (id),
  CONSTRAINT alerts_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
