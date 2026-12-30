import { consumeOtp, issueOtp, OTP_MINUTES } from "./cache.ts";
import { fromNow, HOUR, now } from "./clock.ts";
import { isDuplicate, one, run, type Row } from "./db.ts";
import { appUrl } from "./env.ts";
import { fail, HttpError, json, noContent, redirect, type AuthContext, type Context } from "./http.ts";
import { mailReady, sendMail } from "./mail.ts";
import { check, encrypt, hash, sameText, sha1, sign } from "./secret.ts";
import { grantAdmin, login as startSession, logout as endSession } from "./session.ts";
import * as v from "./validate.ts";

const OK = { ok: true };
const EMAIL_TAKEN = "อีเมลนี้มีบัญชีแล้ว ให้เข้าสู่ระบบ หรือกดลืมรหัสผ่าน";
// ใช้เทียบเมื่อไม่มีบัญชี เวลาตอบจะได้ใกล้กันและเดาไม่ได้ว่าอีเมลไหนมีบัญชี
const DUMMY_HASH = "$2y$12$m0UST8gnDCksLqdsUAXTv.1Rs11zMfdSFRYqs.c86xjRGrFT2cgLO";

export function me({ user }: Context) {
  return {
    user: user && {
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      avatar: user.avatar,
      verified: user.email_verified_at !== null,
      has_face: user.face_descriptor !== null,
      has_password: user.password !== null,
    },
  };
}

const signature = (id: number | string, emailHash: string, expires: number) => sign(`verify-email|${id}|${emailHash}|${expires}`);

async function sendVerification(user: Row) {
  const emailHash = sha1(user.email);
  const expires = Math.floor(fromNow(HOUR).getTime() / 1000);
  await sendMail({
    to: user.email,
    subject: "ยืนยันอีเมล Smart Locker",
    lines: ["กดปุ่มด้านล่างเพื่อยืนยันอีเมลของคุณ", "ถ้าคุณไม่ได้สมัคร ไม่ต้องทำอะไร"],
    action: { label: "ยืนยันอีเมล", url: `${appUrl()}/api/email/verify/${user.id}/${emailHash}?expires=${expires}&signature=${signature(user.id, emailHash, expires)}` },
  });
}

// ส่งอีเมลไม่สำเร็จไม่ควรทำให้สมัครล้มเหลว ผู้ใช้กดส่งซ้ำได้
const sendSafely = (sending: Promise<void>) => sending.catch((e) => console.error("ส่งอีเมลไม่สำเร็จ", e));

/** ไม่มีอีเมลก็ยืนยันบัญชีไม่ได้ บอกตรงๆ ดีกว่าปล่อยให้รอลิงก์ที่ไม่มีวันมา */
function requireMail() {
  if (!mailReady()) throw new HttpError(503, "ระบบส่งอีเมลยังไม่เปิดใช้งาน กรุณาเข้าด้วย Google แทน");
}

export async function register(ctx: Context) {
  requireMail();
  const name = v.text(ctx.body, "name", "ชื่อ", 100);
  const email = v.email(ctx.body);
  const password = v.newPassword(ctx.body);
  v.accepted(ctx.body, "consent", "กรุณายอมรับเงื่อนไขการใช้งาน");
  if (await one("SELECT id FROM users WHERE email = ?", [email])) return fail(EMAIL_TAKEN, 422);

  let id: number;
  try {
    ({ insertId: id } = await run("INSERT INTO users (name, email, password, terms_accepted_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [name, email, await hash(password), now(), now(), now()]));
  } catch (e) {
    if (isDuplicate(e)) return fail(EMAIL_TAKEN, 422);
    throw e;
  }
  await startSession(ctx, id);
  await sendSafely(sendVerification({ id, email }));
  return json(OK, 201);
}

export async function login(ctx: Context) {
  const email = v.email(ctx.body);
  const password = typeof ctx.body.password === "string" ? ctx.body.password : "";
  const user = await one("SELECT id, password FROM users WHERE email = ?", [email]);
  const matches = await check(password, user?.password ?? DUMMY_HASH);
  if (!user?.password || !matches) return fail("อีเมลหรือรหัสผ่านไม่ถูกต้อง", 422);
  await startSession(ctx, user.id);
  return OK;
}

export async function logout(ctx: AuthContext) {
  await endSession(ctx);
  return noContent();
}

export async function resendVerification({ user }: AuthContext) {
  if (user.email_verified_at) return OK;
  requireMail();
  try {
    await sendVerification(user);
  } catch (e) {
    console.error("ส่งอีเมลไม่สำเร็จ", e);
    return fail("ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ หรือเข้าด้วย Google", 502);
  }
  return OK;
}

/** ลิงก์ในอีเมล: เปิดจากเครื่องไหนก็ได้ ตรวจด้วยลายเซ็นของลิงก์ */
export async function verify({ params: [id, emailHash], url }: Context) {
  const expires = Number(url.searchParams.get("expires"));
  const valid = sameText(url.searchParams.get("signature") ?? "", signature(id, emailHash, expires)) && expires * 1000 > now().getTime();
  if (!valid) throw new HttpError(403, "ลิงก์ไม่ถูกต้องหรือหมดอายุ");
  const user = await one("SELECT id, email FROM users WHERE id = ?", [id]);
  if (!user) throw new HttpError(404, "ไม่พบบัญชี");
  if (!sameText(sha1(user.email), emailHash)) throw new HttpError(403, "ลิงก์ไม่ถูกต้องหรือหมดอายุ");
  await run("UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?", [now(), now(), user.id]);
  await grantAdmin(user.id);
  return redirect(`${appUrl()}/login?verified=1`);
}

export async function forgot({ body }: Context) {
  requireMail();
  const email = v.email(body);
  const user = await one("SELECT id, email FROM users WHERE email = ?", [email]);
  if (user) {
    const code = await issueOtp(`password:${user.id}`);
    await sendSafely(
      sendMail({
        to: user.email,
        subject: "รหัส OTP สำหรับตั้งรหัสผ่านใหม่",
        lines: ["รหัส OTP ของคุณสำหรับตั้งรหัสผ่านใหม่", `ใช้ได้ ${OTP_MINUTES} นาที และใช้ได้ครั้งเดียว ห้ามบอกใคร`, "ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร"],
        code,
      }),
    );
  }
  // ตอบเหมือนกันเสมอ จะได้เดาไม่ได้ว่าอีเมลไหนมีบัญชี
  return { message: "ถ้ามีบัญชีของอีเมลนี้ เราได้ส่งรหัส OTP ให้แล้ว" };
}

export async function reset({ body }: Context) {
  const email = v.email(body);
  const code = String(body.code ?? "");
  const password = v.newPassword(body);
  const user = await one("SELECT id FROM users WHERE email = ?", [email]);
  if (!user || !/^\d{6}$/.test(code) || !(await consumeOtp(`password:${user.id}`, code))) return fail("รหัส OTP ไม่ถูกต้องหรือหมดอายุ", 422);

  // กรอก OTP จากอีเมลได้ แปลว่าเป็นเจ้าของอีเมล
  await run("UPDATE users SET password = ?, remember_token = NULL, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?", [await hash(password), now(), now(), user.id]);
  await run("DELETE FROM sessions WHERE user_id = ?", [user.id]);
  return OK;
}

export async function updateProfile({ body, user }: AuthContext) {
  const name = v.text(body, "name", "ชื่อ", 100);
  const phone = v.optionalText(body, "phone", "เบอร์โทร");
  if (phone && !/^0\d{8,9}$/.test(phone)) return fail("เบอร์โทรต้องขึ้นต้นด้วย 0 และมี 9–10 หลัก", 422);
  // cute:1..6 คือรูปน้องน่ารักในเว็บ รูปจาก Google เก็บตามเดิมถ้าไม่ส่งมา
  const avatar = v.optionalText(body, "avatar", "รูปโปรไฟล์");
  if (avatar && !/^cute:[1-6]$/.test(avatar)) return fail("รูปโปรไฟล์ไม่ถูกต้อง", 422);
  await run("UPDATE users SET name = ?, phone = ?, avatar = COALESCE(?, avatar), updated_at = ? WHERE id = ?", [name, phone, avatar, now(), user.id]);
  return OK;
}

/** เปลี่ยนรหัสผ่าน บัญชีที่มีรหัสอยู่แล้วต้องกรอกรหัสเดิม */
export async function updatePassword({ body, user, sessionId }: AuthContext) {
  if (user.password && (typeof body.current !== "string" || !body.current)) return fail("กรุณากรอกรหัสผ่านเดิม", 422);
  const password = v.newPassword(body);
  if (user.password && !(await check(body.current as string, user.password))) return fail("รหัสผ่านเดิมไม่ถูกต้อง", 422);
  await run("UPDATE users SET password = ?, remember_token = NULL, updated_at = ? WHERE id = ?", [await hash(password), now(), user.id]);
  // ออกจากระบบในเครื่องอื่น
  await run("DELETE FROM sessions WHERE user_id = ? AND id <> ?", [user.id, sessionId]);
  return OK;
}

const hasBooking = (user: Row) => one("SELECT id FROM bookings WHERE active_user_id = ?", [user.id]);

export async function saveFace({ body, user }: AuthContext) {
  v.accepted(body, "consent", "กรุณายินยอมให้เก็บข้อมูลใบหน้า");
  const descriptor = v.descriptor(body);
  // ห้ามเปลี่ยนใบหน้าระหว่างมีของฝาก ไม่งั้นคนที่ได้บัญชีไปจะเปิดตู้ได้
  if (await hasBooking(user)) return fail("เปลี่ยนใบหน้าไม่ได้ระหว่างที่มีของฝากอยู่", 409);
  await run("UPDATE users SET face_descriptor = ?, face_consented_at = ?, updated_at = ? WHERE id = ?", [encrypt(JSON.stringify(descriptor)), now(), now(), user.id]);
  return OK;
}

export async function deleteFace({ user }: AuthContext) {
  if (await hasBooking(user)) return fail("ลบข้อมูลใบหน้าได้หลังรับของแล้ว", 409);
  await run("UPDATE users SET face_descriptor = NULL, face_consented_at = NULL, updated_at = ? WHERE id = ?", [now(), user.id]);
  return noContent();
}
