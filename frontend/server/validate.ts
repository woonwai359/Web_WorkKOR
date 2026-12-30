import { HttpError } from "./http.ts";

type Input = Record<string, unknown>;

const reject = (message: string): never => {
  throw new HttpError(422, message);
};

export function text(input: Input, key: string, label: string, max = 255): string {
  const value = input[key];
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return reject(`กรุณากรอก${label}`);
  if ([...trimmed].length > max) return reject(`${label}ยาวเกิน ${max} ตัวอักษร`);
  return trimmed;
}

export const isEmpty = (value: unknown) => value === undefined || value === null || value === "";

export function optionalText(input: Input, key: string, label: string, max = 255): string | null {
  return isEmpty(input[key]) || (typeof input[key] === "string" && !input[key].trim()) ? null : text(input, key, label, max);
}

export function number(input: Input, key: string, label: string, min: number, max: number): number {
  const raw = input[key];
  const value = typeof raw === "number" || (typeof raw === "string" && raw.trim()) ? Number(raw) : NaN;
  if (!Number.isFinite(value) || value < min || value > max) return reject(`${label}ต้องอยู่ระหว่าง ${min} ถึง ${max}`);
  return value;
}

export function integer(input: Input, key: string, label: string, min = 1, max = Number.MAX_SAFE_INTEGER): number {
  const value = number(input, key, label, min, max);
  return Number.isInteger(value) ? value : reject(`${label}ต้องเป็นจำนวนเต็ม`);
}

export function boolean(input: Input, key: string, label: string): boolean {
  const value = input[key];
  if ([true, 1, "1"].includes(value as never)) return true;
  if ([false, 0, "0"].includes(value as never)) return false;
  return reject(`${label}ไม่ถูกต้อง`);
}

export function accepted(input: Input, key: string, message: string) {
  if (![true, 1, "1", "true", "on", "yes"].includes(input[key] as never)) reject(message);
}

export function choice<T extends string>(input: Input, key: string, options: readonly T[]): T {
  return options.includes(input[key] as T) ? (input[key] as T) : reject("ตัวเลือกไม่ถูกต้อง");
}

export function email(input: Input): string {
  const value = text(input, "email", "อีเมล").toLowerCase();
  return /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+$/.test(value) ? value : reject("รูปแบบอีเมลไม่ถูกต้อง");
}

export function pin(input: Input): string {
  const value = String(input.pin ?? "");
  return /^\d{4,6}$/.test(value) ? value : reject("PIN ต้องเป็นตัวเลข 4–6 หลัก");
}

export function newPassword(input: Input): string {
  const value = input.password;
  if (typeof value !== "string" || !value) return reject("กรุณากรอกรหัสผ่าน");
  if (value !== input.password_confirmation) return reject("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
  if ([...value].length < 8) return reject("รหัสผ่านต้องยาวอย่างน้อย 8 ตัว");
  if (!/\p{L}/u.test(value)) return reject("รหัสผ่านต้องมีตัวอักษร");
  if (!/\p{N}/u.test(value)) return reject("รหัสผ่านต้องมีตัวเลข");
  return value;
}

export function descriptor(input: Input): number[] {
  const value = input.descriptor;
  const ok = Array.isArray(value) && value.length === 128 && value.every((n) => typeof n === "number" && n >= -2 && n <= 2);
  return ok ? value : reject("ข้อมูลใบหน้าไม่ถูกต้อง กรุณาสแกนใหม่");
}

/** วันที่จากช่องกรองประวัติ (YYYY-MM-DD) */
export function optionalDate(input: Input, key: string): string | null {
  if (isEmpty(input[key])) return null;
  const value = String(input[key]).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : reject("วันที่ไม่ถูกต้อง");
}
