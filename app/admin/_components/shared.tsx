"use client";

import { useState } from "react";
import { api, useApi } from "../../_components/api";
import { Loading, Notice, type Light, type Status } from "../../_components/ui";

export type AdminLocker = {
  id: number;
  number: string;
  location_id: number;
  shelf: number;
  slot: number;
  /** บอร์ดยังส่งสถานะอยู่ */
  online: boolean;
  has_item: boolean | null;
  name: string;
  status: Status;
  light: Light;
  overdue: boolean;
  door_closed: boolean | null;
  weight: number | null;
  user: string | null;
  started_at: string | null;
};
export type Place = { id: number; name: string; address: string; latitude: number | null; longitude: number | null; price_per_hour: number; shelves: number };
export type AdminEvent = { id: number; at: string; locker: string; user: string | null; type: string; reason: string | null };
export type Overview = {
  device: { seen: string | null; online: boolean | null };
  locations: Place[];
  lockers: AdminLocker[];
  alerts: { id: number; locker: string; message: string; level: string; acknowledged: boolean; resolved: boolean; at: string }[];
  events: AdminEvent[];
};

export const RESULT: Record<string, string> = { pin_failed: "ไม่ผ่าน", face_failed: "ไม่ผ่าน", email_failed: "ไม่ผ่าน", approval_denied: "ปฏิเสธ", approval_requested: "รออนุญาต" };

/** ดึงข้อมูลภาพรวม และส่งคำสั่งแอดมินพร้อมแสดงผลลัพธ์ */
export function useAdmin(query = "") {
  const { data, error, reload } = useApi<Overview>(`/admin/overview${query ? `?${query}` : ""}`, 5000);
  const [failed, setFailed] = useState("");
  const [done, setDone] = useState("");

  async function send(path: string, method = "POST", body?: unknown, success = "บันทึกแล้ว") {
    setFailed("");
    setDone("");
    try {
      await api(path, method, body);
      setDone(success);
      await reload().catch(() => {});
      return true;
    } catch (e) {
      setFailed((e as Error).message);
      return false;
    }
  }

  const notices = (
    <>
      <Notice text={error || failed} />
      <Notice text={done} tone="success" />
    </>
  );
  const pending = data ? null : error ? <Notice text={error} /> : <Loading />;

  return { data, send, notices, pending, reload, setDone };
}

export function Title({ text, sub, children }: { text: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="heading text-2xl font-bold">{text}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export const kg = (grams: number | null) => (grams === null ? "-" : `${(grams / 1000).toFixed(2)} kg`);
