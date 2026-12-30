"use client";

import { useCallback, useEffect, useState } from "react";

export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1];
  const r = await fetch(`/api${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { "X-XSRF-TOKEN": decodeURIComponent(token) } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    const fallback: Record<number, string> = {
      401: "กรุณาเข้าสู่ระบบใหม่",
      403: "คุณไม่มีสิทธิ์ใช้งานส่วนนี้",
      419: "หน้านี้หมดอายุ กรุณารีเฟรช",
      429: "ลองบ่อยเกินไป กรุณารอสักครู่",
    };
    const data = await r.json().catch(() => null);
    throw new Error(fallback[r.status] ?? data?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่");
  }
  return (r.status === 204 ? null : await r.json()) as T;
}

/** ดึงข้อมูล และถามซ้ำทุกช่วงเวลา (ชั่วคราว จนกว่าจะเปลี่ยนเป็น Laravel Reverb) */
export function useApi<T>(path: string, every = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");

  const reload = useCallback(
    () =>
      api<T>(path)
        .then((d) => {
          setData(d);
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
    const timer = setInterval(run, every);
    return () => clearInterval(timer);
  }, [reload, every]);

  return { data, error, reload };
}

export type User = { name: string; email: string; role: string; verified: boolean; has_face: boolean; has_password: boolean; phone: string | null; avatar: string | null };
export type Booking = {
  locker: string;
  location: string;
  started_at: string;
  expires_at: string;
  locked_until: string | null;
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
  deposit: "ฝากของ",
  retrieve: "รับของ",
  pin_failed: "กรอก PIN ผิด",
  face_failed: "ใบหน้าไม่ตรง",
  pin_reset: "ตั้ง PIN ใหม่",
  admin_open: "ผู้ดูแลเปิดฉุกเฉิน",
  maintenance: "เปลี่ยนสถานะซ่อม",
  approval_requested: "ขอรับของแทน",
  approval_allowed: "เจ้าของอนุญาต",
  approval_denied: "เจ้าของปฏิเสธ",
};

export const formatTime = (iso: string) => new Date(iso).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
