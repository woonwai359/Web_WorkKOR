import { query } from "./db.ts";
import { appUrl } from "./env.ts";
import { mailReady } from "./mail.ts";
import { keyReady } from "./secret.ts";

const REASONS: Record<string, string> = {
  not_configured: "ยังไม่ได้ตั้ง DATABASE_URL",
  bad_url: "DATABASE_URL รูปแบบไม่ถูกต้อง",
  denied: "ชื่อผู้ใช้ รหัสผ่าน หรือชื่อฐานข้อมูลใน DATABASE_URL ไม่ถูกต้อง",
  no_tables: "ยังไม่มีตาราง ให้รัน npm run db:setup หรือ Redeploy",
  unreachable: "ติดต่อเซิร์ฟเวอร์ฐานข้อมูลไม่ได้",
};

/** แยกว่าข้อผิดพลาดมาจากการเชื่อมต่อฐานข้อมูลหรือไม่ ถ้าไม่ใช่คืน null */
export function databaseProblem(e: unknown): string | null {
  if (!process.env.DATABASE_URL) return "not_configured";
  const code = (e as { code?: string })?.code ?? "";
  if (code === "ERR_INVALID_URL") return "bad_url";
  if (["ER_ACCESS_DENIED_ERROR", "ER_DBACCESS_DENIED_ERROR", "ER_BAD_DB_ERROR"].includes(code)) return "denied";
  if (code === "ER_NO_SUCH_TABLE") return "no_tables";
  if (/^(ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOST|PROTOCOL_|HANDSHAKE_|CERT_|SELF_SIGNED|UNABLE_TO|DEPTH_ZERO|ERR_TLS)/.test(code)) return "unreachable";
  return null;
}

export const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** บอกว่าส่วนไหนพร้อมใช้ ไม่เปิดเผยค่าใดๆ เปิดดูได้ที่ /api/health */
export async function health() {
  let problem: string | null = null;
  try {
    await query("SELECT 1 FROM users LIMIT 1");
    await query("SELECT 1 FROM lockers LIMIT 1");
  } catch (e) {
    problem = databaseProblem(e) ?? "unreachable";
  }
  return {
    database: { ok: !problem, problem: problem && REASONS[problem] },
    app_key: { ok: keyReady(), problem: keyReady() ? null : "APP_KEY ยังไม่ได้ตั้ง หรือไม่ใช่ base64 ของ 32 ไบต์" },
    google: { ok: googleReady(), problem: googleReady() ? null : "ยังไม่ได้ตั้ง GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET", callback: `${appUrl()}/api/auth/google/callback` },
    mail: { ok: mailReady(), problem: mailReady() ? null : "ยังไม่ได้ตั้ง MAIL_USERNAME, MAIL_PASSWORD และ MAIL_FROM_ADDRESS" },
    device: { ok: Boolean(process.env.DEVICE_KEY), problem: process.env.DEVICE_KEY ? null : "ยังไม่ได้ตั้ง DEVICE_KEY (ใส่เมื่อจะต่อ ESP32)" },
  };
}
