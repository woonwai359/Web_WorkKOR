import { prune } from "./cache.ts";
import { now } from "./clock.ts";
import { one, run } from "./db.ts";
import { appUrl } from "./env.ts";
import { readCookie, type Context } from "./http.ts";
import { randomToken, sha256 } from "./secret.ts";

const NAME = "locker_session";
const LIFETIME = 120 * 60; // วินาที นับจากใช้งานครั้งล่าสุด

const unix = () => Math.floor(now().getTime() / 1000);

/** cookie ที่ JavaScript อ่านไม่ได้ และไม่ถูกส่งจากเว็บอื่นแบบ POST */
export const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${appUrl().startsWith("https:") ? "; Secure" : ""}`;

export async function loadSession(ctx: Context) {
  const token = readCookie(ctx.request, NAME);
  if (!token) return;
  const id = sha256(token); // ฐานข้อมูลเก็บเฉพาะ hash
  const row = await one("SELECT u.*, s.last_activity FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.last_activity > ?", [id, unix() - LIFETIME]);
  if (!row) return;
  const { last_activity, ...user } = row;
  ctx.sessionId = id;
  ctx.user = user as Context["user"];
  if (last_activity < unix() - 60) {
    await run("UPDATE sessions SET last_activity = ? WHERE id = ?", [unix(), id]);
    ctx.cookies.push(cookie(NAME, token, LIFETIME));
  }
}

/** เจ้าของอีเมลใน ADMIN_EMAIL เป็นผู้ดูแลเองเมื่อยืนยันอีเมลแล้ว ใช้ตั้งผู้ดูแลคนแรก */
export async function grantAdmin(userId: number) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (email) await run("UPDATE users SET role = 'admin' WHERE id = ? AND email = ? AND email_verified_at IS NOT NULL", [userId, email]);
}

export async function login(ctx: Context, userId: number) {
  if (ctx.sessionId) await run("DELETE FROM sessions WHERE id = ?", [ctx.sessionId]);
  await run("DELETE FROM sessions WHERE last_activity <= ?", [unix() - LIFETIME]);
  await prune();
  await grantAdmin(userId);
  const token = randomToken();
  await run("INSERT INTO sessions (id, user_id, ip_address, user_agent, payload, last_activity) VALUES (?, ?, ?, ?, '', ?)", [
    sha256(token), userId, ctx.ip.slice(0, 45), (ctx.request.headers.get("user-agent") ?? "").slice(0, 500), unix(),
  ]);
  ctx.cookies.push(cookie(NAME, token, LIFETIME));
}

export async function logout(ctx: Context) {
  await run("DELETE FROM sessions WHERE id = ?", [ctx.sessionId]);
  ctx.cookies.push(cookie(NAME, "", 0));
}
