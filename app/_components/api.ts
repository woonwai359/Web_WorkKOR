"use client";

import { useCallback, useEffect, useState } from "react";
import { announce, isLive, onLive } from "./live";

// หลายส่วนของหน้าขอข้อมูลเดียวกันพร้อมกัน (เช่น /me) ให้ใช้คำขอเดียว
const pending = new Map<string, Promise<unknown>>();

function get<T>(path: string): Promise<T> {
  const running = pending.get(path) as Promise<T> | undefined;
  if (running) return running;
  const request = api<T>(path).finally(() => {
    if (pending.get(path) === request) pending.delete(path);
  });
  pending.set(path, request);
  return request;
}

export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(`/api${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  // ข้อมูลอาจเปลี่ยนแล้ว คำขอถัดไปต้องไม่ไปใช้คำตอบที่ขอไว้ก่อนหน้า
  if (method !== "GET") {
    pending.clear();
    if (r.ok || r.status === 423) announce(); // เครื่องอื่นและตู้จะอัปเดตทันที
  }
  if (!r.ok) {
    const fallback: Record<number, string> = {
      401: "กรุณาเข้าสู่ระบบใหม่",
      403: "คุณไม่มีสิทธิ์ใช้งานส่วนนี้",
      429: "ลองบ่อยเกินไป กรุณารอสักครู่",
    };
    const data = await r.json().catch(() => null);
    throw new Error(fallback[r.status] ?? data?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่");
  }
  return (r.status === 204 ? null : await r.json()) as T;
}

/** ดึงข้อมูล และดึงใหม่ทันทีเมื่อมีสัญญาณเรียลไทม์ ถ้าช่องเรียลไทม์หลุดจะถามซ้ำทุก every มิลลิวินาทีแทน */
export function useApi<T>(path: string | null, every = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");

  const reload = useCallback(
    async () =>
      path === null
        ? undefined
        : get<T>(path)
        .then((d) => {
          // ข้อมูลเหมือนเดิมไม่ต้องวาดหน้าใหม่
          setData((old) => (JSON.stringify(old) === JSON.stringify(d) ? old : d));
          setError("");
        })
        .catch((e: Error) => {
          setError(e.message);
          throw e;
        }),
    [path],
  );

  useEffect(() => {
    const run = () => reload().catch(() => {}); // ข้อความผิดพลาดเก็บไว้ใน error แล้ว
    run();
    if (!every) return;
    // ไม่มีใครดูอยู่ก็ไม่ต้องถาม กลับมาเปิดแล้วดึงใหม่ทันที
    let missed = 0;
    const timer = setInterval(() => {
      if (document.hidden || (isLive() && ++missed * every < 10_000)) return; // ต่อติดอยู่ เช็คซ้ำทุก 10 วินาที เผื่อสัญญาณหาย
      missed = 0;
      run();
    }, every);
    const off = onLive(() => document.hidden || run());
    const back = () => document.hidden || run();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(timer);
      off();
      document.removeEventListener("visibilitychange", back);
    };
  }, [reload, every]);

  return { data, error, reload };
}

export type User = { name: string; email: string; role: string; verified: boolean; has_face: boolean; has_password: boolean; phone: string | null; avatar: string | null };
export type Booking = {
  stage: "reserved" | "stored" | "requested" | "approved" | "leaving";
  stage_until: string | null;
  online: boolean;
  locker: string;
  location: string;
  started_at: string;
  expires_at: string;
  locked_until: string | null;
  /** ล็อกจนกว่าผู้ดูแลจะเปิด */
  admin_only: boolean;
  /** ผิดครบกำหนดแล้ว ต้องยืนยันทางอีเมล */
  need_email: boolean;
  door_closed: boolean | null;
  weight: number | null;
};
export type MyData = {
  booking: Booking | null;
  events: { id: number; type: string; locker: string; at: string }[];
  alerts: { id: number; locker: string; message: string; at: string }[];
  approvals: { id: number; photo: string; at: string }[];
  receipt: { locker: string; in: number; out: number | null; readings: number[] } | null;
};

export const EVENT_LABEL: Record<string, string> = {
  reserve: "จองตู้",
  reserve_expired: "จองหมดเวลา",
  reserve_cancelled: "ยกเลิกการจอง",
  scan_requested: "กด PIN ที่ตู้ขอเอาของออก",
  face_ok: "สแกนหน้าผ่าน",
  email_ok: "ยืนยันอีเมลผ่าน",
  deposit: "ฝากของ",
  retrieve: "รับของ",
  pin_failed: "กรอก PIN ผิด",
  face_failed: "ใบหน้าไม่ตรง",
  email_failed: "รหัสอีเมลผิด",
  pin_reset: "ตั้ง PIN ใหม่",
  admin_open: "ผู้ดูแลเปิดฉุกเฉิน",
  maintenance: "เปลี่ยนสถานะซ่อม",
  approval_requested: "ขอรับของแทน",
  approval_allowed: "เจ้าของอนุญาต",
  approval_denied: "เจ้าของปฏิเสธ",
};

export const formatTime = (iso: string) => new Date(iso).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
