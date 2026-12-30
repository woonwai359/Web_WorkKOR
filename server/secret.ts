import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
export const sha1 = (text: string) => createHash("sha1").update(text).digest("hex");
export const randomToken = () => randomBytes(32).toString("base64url");

export function sameText(a: string, b: string) {
  return timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
}

function appKey(): Buffer {
  const key = Buffer.from((process.env.APP_KEY ?? "").replace(/^base64:/, ""), "base64");
  if (key.length !== 32) throw new Error("APP_KEY ต้องเป็น base64 ของข้อมูล 32 ไบต์");
  return key;
}

export function keyReady() {
  try {
    return Boolean(appKey());
  } catch {
    return false;
  }
}

export const sign = (text: string) => createHmac("sha256", appKey()).update(text).digest("hex");

// รูปแบบเดียวกับ Crypt ของ Laravel (AES-256-CBC + HMAC) ข้อมูลใบหน้าเดิมจึงอ่านต่อได้ด้วย APP_KEY เดิม
export function encrypt(text: string): string {
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", appKey(), iv);
  const value = cipher.update(text, "utf8", "base64") + cipher.final("base64");
  const iv64 = iv.toString("base64");
  return Buffer.from(JSON.stringify({ iv: iv64, value, mac: sign(iv64 + value), tag: "" })).toString("base64");
}

export function decrypt(payload: string): string {
  const { iv, value, mac } = JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
  if (!sameText(mac, sign(iv + value))) throw new Error("ถอดรหัสไม่ได้ APP_KEY ไม่ตรงกับตอนที่บันทึก");
  const decipher = createDecipheriv("aes-256-cbc", appKey(), Buffer.from(iv, "base64"));
  return decipher.update(value, "base64", "utf8") + decipher.final("utf8");
}

const rounds = () => Number(process.env.BCRYPT_ROUNDS || 12);

// ใช้ prefix $2y$ เพื่อให้ Laravel ตรวจ hash ชุดนี้ได้ด้วย
export const hash = async (text: string) => (await bcrypt.hash(text, rounds())).replace(/^\$2b\$/, "$2y$");
export const check = (text: string, hashed: string) => bcrypt.compare(text, hashed);

/** เทียบระยะห่างของตัวเลขใบหน้า 128 ค่า ยิ่งน้อยยิ่งเหมือน */
export function faceMatches(encrypted: string | null, descriptor: number[]): boolean {
  if (!encrypted) return false;
  const saved = JSON.parse(decrypt(encrypted)) as number[];
  return Math.sqrt(saved.reduce((sum, value, i) => sum + (value - descriptor[i]) ** 2, 0)) < 0.5;
}
