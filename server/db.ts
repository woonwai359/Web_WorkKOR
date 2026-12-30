import { AsyncLocalStorage } from "node:async_hooks";
import mysql from "mysql2";
import type { Pool, PoolConnection } from "mysql2/promise";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;
type Param = string | number | boolean | Date | null;

const LOCAL = ["localhost", "127.0.0.1", "::1", "[::1]"];

/** ฐานข้อมูลบนคลาวด์บังคับใช้ TLS ในเครื่องไม่ต้อง */
export function connectionOptions(url = process.env.DATABASE_URL): mysql.PoolOptions {
  if (!url) throw new Error("ยังไม่ได้ตั้ง DATABASE_URL");
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
    timezone: "Z",
    charset: "utf8mb4",
    ...(LOCAL.includes(u.hostname) ? { allowPublicKeyRetrieval: true } : { ssl: { minVersion: "TLSv1.2", ca: process.env.DATABASE_CA?.replaceAll("\\n", "\n") } }),
  };
}

// เก็บไว้ที่ globalThis เพื่อไม่ให้ next dev เปิด connection ใหม่ทุกครั้งที่แก้โค้ด
const store = globalThis as typeof globalThis & { lockerPool?: Pool };

function pool(): Pool {
  if (!store.lockerPool) {
    // Vercel เปิดได้หลาย instance จึงให้แต่ละตัวใช้ connection น้อยๆ
    const raw = mysql.createPool({ ...connectionOptions(), connectionLimit: 5, maxIdle: 1, idleTimeout: 30_000 });
    raw.on("connection", (c) => c.query("SET time_zone = '+00:00'"));
    store.lockerPool = raw.promise();
  }
  return store.lockerPool;
}

export async function closeDb() {
  const old = store.lockerPool;
  store.lockerPool = undefined;
  await old?.end().catch(() => {}); // ต่อไม่ติดตั้งแต่แรกก็ไม่มีอะไรต้องปิด
}

const current = new AsyncLocalStorage<PoolConnection>();

/** query ที่เรียกภายใน transaction() จะใช้ connection เดียวกันเอง */
export async function query(sql: string, params: Param[] = []): Promise<Row[]> {
  const [rows] = await (current.getStore() ?? pool()).query(sql, params);
  return rows as Row[];
}

export const one = async (sql: string, params: Param[] = []): Promise<Row | undefined> => (await query(sql, params))[0];

export async function run(sql: string, params: Param[] = []): Promise<{ insertId: number; affectedRows: number }> {
  const [result] = await (current.getStore() ?? pool()).query(sql, params);
  return result as unknown as { insertId: number; affectedRows: number };
}

/** commit เมื่อ fn คืนค่า (รวมถึงคำตอบที่เป็นข้อผิดพลาด เพื่อให้นับจำนวนครั้งที่ผิดได้) และ rollback เมื่อ throw */
export async function transaction<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  if (current.getStore()) return fn(); // อยู่ใน transaction แล้ว ใช้ตัวเดิมต่อ
  const connection = await pool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await current.run(connection, fn);
    await connection.commit();
    return result;
  } catch (e) {
    await connection.rollback().catch(() => {});
    if ((e as { code?: string }).code !== "ER_LOCK_DEADLOCK" || tries <= 1) throw e;
  } finally {
    connection.release();
  }
  return transaction(fn, tries - 1);
}

export const isDuplicate = (e: unknown) => (e as { code?: string })?.code === "ER_DUP_ENTRY";
