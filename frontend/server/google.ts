import { now } from "./clock.ts";
import { one, run } from "./db.ts";
import { appUrl } from "./env.ts";
import { readCookie, redirect, type Context } from "./http.ts";
import { randomToken, sameText } from "./secret.ts";
import { cookie, login } from "./session.ts";

const STATE = "google_state";
const home = (path = "") => redirect(`${appUrl()}/${path}`);
const callbackUrl = () => `${appUrl()}/api/auth/google/callback`;

export function start(ctx: Context) {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id || !process.env.GOOGLE_CLIENT_SECRET) return home("?login_error=not_configured");

  // จำไว้ใน cookie: ล็อกอินจากหน้าแอดมินให้กลับไปหน้าแอดมิน และผู้ใช้ยอมรับเงื่อนไขแล้วหรือยัง
  const next = ctx.url.searchParams.get("next") === "admin" ? "admin" : "me";
  const consent = ["1", "true", "on", "yes"].includes(ctx.url.searchParams.get("consent") ?? "") ? "1" : "0";
  const state = randomToken();
  ctx.cookies.push(cookie(STATE, `${state}.${next}.${consent}`, 600));

  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: id, redirect_uri: callbackUrl(), response_type: "code", scope: "openid email profile", state })}`);
}

type Profile = { sub: string; email: string; email_verified: boolean; name?: string; picture?: string };

async function fetchProfile(code: string): Promise<Profile> {
  const token = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: callbackUrl(), grant_type: "authorization_code",
    }),
  });
  if (!token.ok) throw new Error(`Google token ${token.status}`);
  const { access_token } = await token.json();
  const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${access_token}` } });
  if (!profile.ok) throw new Error(`Google userinfo ${profile.status}`);
  return profile.json();
}

export async function callback(ctx: Context) {
  const [state, next, consent] = (readCookie(ctx.request, STATE) ?? "").split(".");
  ctx.cookies.push(cookie(STATE, "", 0));
  const code = ctx.url.searchParams.get("code");
  if (!state || !code || !sameText(state, ctx.url.searchParams.get("state") ?? "")) return home("?login_error=failed");

  let google: Profile;
  try {
    google = await fetchProfile(code);
  } catch (e) {
    console.error("ล็อกอิน Google ไม่สำเร็จ", e);
    return home("?login_error=failed");
  }
  if (google.email_verified !== true || !google.sub || !google.email) return home("?login_error=failed");

  // ผูกบัญชีด้วยอีเมล: Google ยืนยันแล้วว่าเป็นเจ้าของอีเมลนี้
  const email = google.email.toLowerCase();
  const user = (await one("SELECT * FROM users WHERE google_id = ?", [google.sub])) ?? (await one("SELECT * FROM users WHERE email = ?", [email]));
  const accepted = consent === "1" ? now() : null;
  const picture = google.picture && google.picture.length <= 2048 ? google.picture : null;

  let id: number;
  if (user) {
    id = user.id;
    // บัญชีอีเมลที่ยังไม่ยืนยัน อาจมีคนอื่นสมัครดักไว้ จึงทิ้งรหัสผ่าน ใบหน้า และ session เดิม
    if (!user.email_verified_at) {
      await run("UPDATE users SET password = NULL, face_descriptor = NULL, face_consented_at = NULL WHERE id = ?", [id]);
      await run("DELETE FROM sessions WHERE user_id = ?", [id]);
    }
    await run(
      "UPDATE users SET google_id = ?, avatar = ?, email_verified_at = COALESCE(email_verified_at, ?), terms_accepted_at = COALESCE(?, terms_accepted_at), updated_at = ? WHERE id = ?",
      [google.sub, user.avatar?.startsWith("cute:") ? user.avatar : picture, now(), accepted, now(), id],
    );
  } else {
    if (!accepted) return home("login?login_error=need_consent");
    ({ insertId: id } = await run(
      "INSERT INTO users (name, email, google_id, avatar, email_verified_at, terms_accepted_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [(google.name || email).slice(0, 255), email, google.sub, picture, now(), accepted, now(), now()],
    ));
  }

  await login(ctx, id);
  return home(next === "admin" ? "admin" : "me");
}
