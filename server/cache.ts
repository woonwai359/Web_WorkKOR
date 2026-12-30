import { randomInt } from "node:crypto";
import { MINUTE, now } from "./clock.ts";
import { one, run, transaction } from "./db.ts";
import { HttpError } from "./http.ts";
import { sameText, sha256 } from "./secret.ts";

// Vercel ไม่มีหน่วยความจำร่วมกันระหว่าง instance จึงเก็บในตาราง cache
const unix = () => Math.floor(now().getTime() / 1000);

export async function put(key: string, value: string, seconds: number) {
  await run("INSERT INTO cache (`key`, value, expiration) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), expiration = VALUES(expiration)", [key, value, unix() + seconds]);
}

export const get = async (key: string) => (await one("SELECT value FROM cache WHERE `key` = ? AND expiration > ?", [key, unix()]))?.value as string | undefined;

export const forget = (key: string) => run("DELETE FROM cache WHERE `key` = ?", [key]);

/** ลบของหมดอายุ เรียกตอนล็อกอินก็พอ */
export const prune = () => run("DELETE FROM cache WHERE expiration <= ?", [unix()]);

/** จำกัดจำนวนครั้งต่อนาที */
export async function throttle(key: string, limit: number) {
  const name = `rate:${sha256(key)}`;
  const time = unix();
  // MySQL คิดจากซ้ายไปขวา value จึงยังเห็น expiration เดิม
  await run(
    "INSERT INTO cache (`key`, value, expiration) VALUES (?, '1', ?) ON DUPLICATE KEY UPDATE value = IF(expiration <= ?, 1, value + 1), expiration = IF(expiration <= ?, VALUES(expiration), expiration)",
    [name, time + 60, time, time],
  );
  if (Number(await get(name)) > limit) throw new HttpError(429, "ลองบ่อยเกินไป กรุณารอสักครู่");
}

/** รหัส OTP 6 หลัก เก็บเป็น hash ใช้ได้ครั้งเดียว กรอกผิดเกิน 5 ครั้งต้องขอใหม่ */
export const OTP_MINUTES = 10;
const MAX_TRIES = 5;

export async function issueOtp(key: string, minutes = OTP_MINUTES): Promise<string> {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await put(`otp:${key}`, JSON.stringify({ hash: sha256(code), tries: 0 }), (minutes * MINUTE) / 1000);
  return code;
}

export function consumeOtp(key: string, code: string): Promise<boolean> {
  return transaction(async () => {
    const row = await one("SELECT value FROM cache WHERE `key` = ? AND expiration > ? FOR UPDATE", [`otp:${key}`, unix()]);
    if (!row) return false;
    const saved = JSON.parse(row.value) as { hash: string; tries: number };
    const ok = sameText(saved.hash, sha256(code));
    if (ok || ++saved.tries >= MAX_TRIES) await forget(`otp:${key}`);
    else await run("UPDATE cache SET value = ? WHERE `key` = ?", [JSON.stringify(saved), `otp:${key}`]);
    return ok;
  });
}
