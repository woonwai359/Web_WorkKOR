import { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mysql from "mysql2/promise";

// ใช้ฐานข้อมูลแยกบน container db_test เท่านั้น แต่ละไฟล์เทสต์มีฐานของตัวเองจึงรันพร้อมกันได้
const SERVER = "mysql://root:test@127.0.0.1:3308";
const name = `locker_test_${process.pid}`;
Object.assign(process.env, {
  DATABASE_URL: `${SERVER}/${name}`,
  APP_KEY: `base64:${randomBytes(32).toString("base64")}`,
  APP_URL: "http://localhost:3000",
  BCRYPT_ROUNDS: "4",
  DEVICE_KEY: "test-device-key",
  MAIL_USERNAME: "",
  ADMIN_EMAIL: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
});

const { createTables, seed } = await import("../db/setup.ts");
const { clock, now } = await import("../server/clock.ts");
const db = await import("../server/db.ts");
const { encrypt, hash } = await import("../server/secret.ts");
const { handle } = await import("../server/routes.ts");
export { clock, createTables, db, handle, now, seed };

export const face: number[] = Array(128).fill(0.1);
export const stranger: number[] = Array(128).fill(-0.1);

export function useDatabase() {
  before(async () => {
    const root = await mysql.createConnection(SERVER);
    await root.query(`CREATE DATABASE ${name}`);
    await root.end();
    await createTables();
  });
  after(async () => {
    await db.query(`DROP DATABASE ${name}`);
    await db.closeDb();
  });
}

export async function resetData() {
  clock.offset = 0;
  await db.transaction(async () => {
    for (const table of ["approvals", "alerts", "events", "bookings", "lockers", "locations", "sessions", "cache", "users"]) await db.query(`DELETE FROM ${table}`);
  });
  for (const [name, prefix, count] of [["จุดทดสอบ A", "A", 8], ["จุดทดสอบ B", "B", 4]] as const) {
    const { insertId } = await db.run("INSERT INTO locations (name, address, shelves) VALUES (?, 'ทดสอบ', ?)", [name, Math.ceil(count / 4)]);
    for (let i = 0; i < count; i++) await db.run("INSERT INTO lockers (location_id, number, shelf, slot) VALUES (?, ?, ?, ?)", [insertId, `${prefix}${i + 1}`, Math.floor(i / 4) + 1, (i % 4) + 1]);
  }
}

export const travel = (minutes: number) => void (clock.offset += minutes * 60_000);

/* eslint-disable @typescript-eslint/no-explicit-any */
type Reply = { status: number; body: any; headers: Headers };

/** เบราว์เซอร์จำลอง จำ cookie เองเหมือนของจริง */
export class Client {
  jar = new Map<string, string>();

  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
    const response = await handle(
      new Request(`http://localhost:3000${path}`, {
        method,
        headers: { "Content-Type": "application/json", Cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    for (const line of response.headers.getSetCookie()) {
      const [, key, value] = /^([^=]+)=([^;]*)/.exec(line)!;
      if (line.includes("Max-Age=0")) this.jar.delete(key);
      else this.jar.set(key, value);
    }
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
  }

  get = (path: string, headers?: Record<string, string>) => this.send("GET", path, undefined, headers);
  post = (path: string, body: unknown = {}, headers?: Record<string, string>) => this.send("POST", path, body, headers);
  delete = (path: string) => this.send("DELETE", path);

  /** ส่งแล้วต้องได้สถานะตามที่คาด */
  async expect(status: number, method: string, path: string, body?: unknown, headers?: Record<string, string>) {
    const reply = await this.send(method, path, body, headers);
    assert.equal(reply.status, status, `${method} ${path} -> ${JSON.stringify(reply.body)}`);
    return reply.body;
  }
}

let count = 0;

/** ผู้ใช้ที่ยืนยันอีเมลแล้ว ล็อกอินผ่าน API จริง */
export async function signIn({ role = "user", withFace = false } = {}) {
  const email = `user${++count}@example.test`;
  const { insertId: id } = await db.run("INSERT INTO users (name, email, password, role, face_descriptor, email_verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    `User ${count}`, email, await hash("secret123"), role, withFace ? encrypt(JSON.stringify(face)) : null, now(), now(),
  ]);
  const client = new Client();
  await client.expect(200, "POST", "/api/login", { email, password: "secret123" }, { "X-Real-IP": email });
  return { client, id, email };
}

export const freeLocker = async () => (await db.one("SELECT * FROM lockers WHERE status = 'available' ORDER BY id LIMIT 1"))!;
export const lockerStatus = async (id: number) => (await db.one("SELECT status FROM lockers WHERE id = ?", [id]))!.status;

export async function light(id: number): Promise<string> {
  const { body } = await new Client().get("/api/locations");
  return body.data.flatMap((l: any) => l.lockers).find((l: any) => l.id === id).light;
}

/** ดักอีเมลที่ระบบพิมพ์ออก terminal ตอนยังไม่ตั้งค่า SMTP */
export async function captureMail(work: () => Promise<unknown>): Promise<string> {
  const original = console.info;
  let text = "";
  console.info = (message: string) => void (text += message);
  try {
    await work();
  } finally {
    console.info = original;
  }
  return text;
}
