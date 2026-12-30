"use client";

import { useEffect, useState } from "react";
import type { Booking } from "./api";

/** ปุ่มตัวอักษรบนแป้นกดของแต่ละตู้ */
export const keyOf = (locker: string) => /^T([1-4])$/.exec(locker)?.[1].replace(/./, (n) => "ABCD"[Number(n) - 1]) ?? null;

export function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  const left = until ? Math.max(0, Math.round((new Date(until).getTime() - now) / 1000)) : 0;
  return { left, text: `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}` };
}

function Key({ children }: { children: string }) {
  return <kbd className="mx-0.5 inline-grid h-9 min-w-9 place-items-center rounded-lg border-2 border-b-4 border-brand/40 bg-white px-2 font-sans text-lg font-bold text-brand">{children}</kbd>;
}

const TITLE: Record<Booking["stage"], string> = {
  reserved: "ไปกด PIN ที่ตู้",
  stored: "ฝากของอยู่",
  requested: "รอสแกนใบหน้า",
  approved: "ยืนยันแล้ว กดเปิดที่ตู้ได้เลย",
  leaving: "ตู้เปิดแล้ว หยิบของได้",
};

/** บอกว่าตอนนี้ต้องทำอะไรที่ตู้ พร้อมเวลาที่เหลือ */
export default function StageCard({ booking, children }: { booking: Booking; children?: React.ReactNode }) {
  const { left, text } = useCountdown(booking.stage_until);
  const letter = keyOf(booking.locker);

  return (
    <div className="card text-center" role="status">
      <p className="text-sm text-muted">
        ตู้ {booking.locker} · {booking.location}
      </p>
      <h2 className="text-2xl font-bold">{TITLE[booking.stage]}</h2>
      {booking.stage_until && (
        <p className={`my-2 text-5xl leading-none font-bold tabular-nums ${left <= 60 ? "text-rose-600" : "text-brand"}`} aria-label={`เหลือเวลา ${text}`}>
          {text}
        </p>
      )}

      {(booking.stage === "reserved" || booking.stage === "stored") && (
        <>
          {booking.stage === "stored" && <p className="mt-2">ถ้าจะเอาของออก ให้ไปที่ตู้แล้วกด</p>}
          <p className="my-3">
            {letter && <Key>{letter}</Key>} แล้ว <Key>PIN</Key> แล้ว <Key>#</Key>
          </p>
          <p className="text-sm text-muted">{booking.stage === "reserved" ? "ตู้จะเปิดให้ใส่ของ เสร็จแล้วกด * เพื่อปิดตู้ ถ้าหมดเวลาการจองจะถูกยกเลิก" : "จากนั้นเว็บจะแจ้งเตือนให้สแกนใบหน้าบนมือถือ"}</p>
        </>
      )}
      {booking.stage === "approved" && (
        <>
          <p className="my-3">
            {letter && <Key>{letter}</Key>} แล้ว <Key>#</Key>
          </p>
          <p className="text-sm text-muted">ตู้จะส่งเสียงและกะพริบสีขาวรออยู่ กดแล้วตู้เปิดทันที</p>
        </>
      )}
      {booking.stage === "leaving" && (
        <p className="my-3">
          หยิบของให้หมด แล้วกด <Key>*</Key> เพื่อปิดตู้
        </p>
      )}
      {!booking.online && <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-sm font-bold text-amber-900">ตู้ยังไม่ออนไลน์ แป้นกดที่ตู้จะยังใช้ไม่ได้</p>}
      {children}
    </div>
  );
}
