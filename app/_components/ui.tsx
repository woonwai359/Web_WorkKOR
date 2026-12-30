"use client";

import Link from "next/link";
import { useState } from "react";
import { api, useApi, type User } from "./api";
import { Icon, type IconName } from "./icons";
import Mascot from "./Mascot";

export type Status = "available" | "reserved" | "occupied" | "out_of_service";
export type Light = "green" | "red" | "blue" | "yellow" | "alarm" | "off";

// ตรงกับความหมายของสีไฟที่ตู้
export const LIGHT: Record<Light, { name: string; label: string; meaning: string; box: string; dot: string }> = {
  green: { name: "เขียว", label: "ว่าง", meaning: "ว่าง พร้อมใช้", box: "border-emerald-300 bg-emerald-50 text-emerald-800", dot: "bg-emerald-500 shadow-emerald-400" },
  red: { name: "แดง", label: "มีคนใช้", meaning: "มีคนใช้อยู่", box: "border-rose-300 bg-rose-50 text-rose-800", dot: "bg-rose-600 shadow-rose-400" },
  blue: { name: "น้ำเงิน", label: "กำลังใช้งาน", meaning: "กำลังเลือก จองแล้ว หรือกำลังยืนยันตัวตน", box: "border-blue-400 bg-blue-50 text-blue-800", dot: "bg-blue-600 shadow-blue-400" },
  yellow: { name: "เหลือง", label: "มีปัญหา", meaning: "ประตูปิดไม่สนิท ลืมของ หรือมีปัญหาเล็กน้อย", box: "border-amber-400 bg-amber-100 text-amber-900", dot: "bg-amber-400 shadow-amber-300" },
  alarm: { name: "แดงกะพริบ + เสียง", label: "แจ้งเหตุ", meaning: "ถูกงัด หรือยืนยันผิดเกินกำหนด", box: "alarm-box border-rose-600 bg-rose-100 text-rose-900", dot: "blink-light bg-rose-600 shadow-rose-500" },
  off: { name: "ดับ", label: "ปิดซ่อม", meaning: "ปิดซ่อม", box: "border-slate-300 bg-slate-100 text-slate-600", dot: "bg-slate-400 shadow-transparent" },
};

export function Led({ light, className = "h-2.5 w-2.5" }: { light: Light; className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 rounded-full shadow-[0_0_8px_2px] ${LIGHT[light].dot} ${className}`} />;
}

export type Location = {
  id: number;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  price_per_hour: number;
  lockers: { id: number; number: string; status: Status; light: Light; /** เรากำลังเลือกช่องนี้อยู่ */ mine: boolean; shelf: number; slot: number; online: boolean; has_item: boolean | null }[];
};

export const STATUS: Record<Status, { label: string; box: string }> = {
  available: { label: "ว่าง", box: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  reserved: { label: "จองแล้ว", box: "border-amber-300 bg-amber-50 text-amber-800" },
  occupied: { label: "มีคนใช้", box: "border-rose-200 bg-rose-50 text-rose-800" },
  out_of_service: { label: "ปิดซ่อม", box: "border-slate-300 bg-slate-100 text-slate-600" },
};

export function PageTitle({ icon, title, sub }: { icon: IconName; title: string; sub: string }) {
  return (
    <div className="hero mb-5 flex items-center gap-3 rounded-2xl border border-line p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-tint text-brand">
        <Icon name={icon} />
      </span>
      <div>
        <h1 className="text-2xl leading-tight font-bold">{title}</h1>
        <p className="text-sm text-muted">{sub}</p>
      </div>
      <Mascot mood={icon === "keypad" ? "think" : "happy"} className="ml-auto w-16" />
    </div>
  );
}

export function Notice({ text, tone = "error" }: { text: string; tone?: "error" | "success" }) {
  if (!text) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`my-3 rounded-lg border px-4 py-2 text-sm ${tone === "error" ? "shake border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
    >
      {text}
    </p>
  );
}

/** แสดงเนื้อหาเฉพาะคนที่เข้าสู่ระบบแล้ว */
export function RequireUser({ face = false, children }: { face?: boolean; children: (user: User) => React.ReactNode }) {
  const { data, error } = useApi<{ user: User | null }>("/me");

  if (!data) return error ? <Notice text={error} /> : <Loading />;
  if (!data.user) {
    return (
      <div className="card pop text-center">
        <Mascot className="mx-auto w-32" />
        <p className="my-3">เข้าสู่ระบบก่อน แล้วน้องตู้จะดูแลของให้ครับ</p>
        <Link href="/login" className="btn">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  }
  if (!data.user.verified) return <VerifyEmail email={data.user.email} />;
  if (face && !data.user.has_face) {
    return (
      <div className="card pop text-center">
        <Mascot mood="think" className="mx-auto w-32" />
        <p className="my-3">ขอจำหน้าคุณก่อนนะครับ กรุณาลงทะเบียนใบหน้า</p>
        <Link href="/register" className="btn">
          ลงทะเบียนใบหน้า
        </Link>
      </div>
    );
  }
  return <>{children(data.user)}</>;
}

function VerifyEmail({ email }: { email: string }) {
  const [message, setMessage] = useState("");

  return (
    <div className="card pop text-center">
      <Mascot mood="think" className="mx-auto w-32" />
      <p className="my-3">
        กรุณายืนยันอีเมลก่อนใช้งาน เราส่งลิงก์ไปที่ <b className="break-all">{email}</b>
      </p>
      <Notice text={message} tone="success" />
      <div className="flex flex-wrap justify-center gap-3">
        <button
          className="btn-soft"
          onClick={() =>
            api("/email/resend", "POST")
              .then(() => setMessage("ส่งลิงก์ใหม่แล้ว"))
              .catch((e: Error) => setMessage(e.message))
          }
        >
          ส่งลิงก์อีกครั้ง
        </button>
        <button className="btn" onClick={() => window.location.reload()}>
          ยืนยันแล้ว
        </button>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="card text-center text-muted" role="status">
      <Mascot mood="sleep" className="mx-auto w-24" />
      กำลังโหลด…
    </div>
  );
}

export function Steps({ names, current }: { names: string[]; current: number }) {
  return (
    <ol className="mb-4 flex justify-between gap-2">
      {names.map((name, i) => (
        <li key={name} aria-current={i === current ? "step" : undefined} className="flex-1 text-center text-sm">
          <span className={`mb-1 block h-1.5 rounded-full ${i <= current ? "bg-brand" : "bg-line"}`} />
          {name}
        </li>
      ))}
    </ol>
  );
}

export function PinPad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "ล้าง", "0", "ลบ"];
  const press = (k: string) => onChange(k === "ล้าง" ? "" : k === "ลบ" ? value.slice(0, -1) : (value + k).slice(0, 6));

  return (
    <div
      className="mx-auto max-w-64"
      tabIndex={0}
      onKeyDown={(e) => {
        if (/^\d$/.test(e.key)) press(e.key);
        if (e.key === "Backspace") press("ลบ");
      }}
    >
      <div className="mb-4 flex justify-center gap-2" role="status" aria-label={`กรอกแล้ว ${value.length} หลัก`}>
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 border-brand transition duration-200 ${i < value.length ? "scale-125 bg-brand" : "bg-white"}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button key={k} type="button" onClick={() => press(k)} className="btn-soft min-h-13 text-lg">
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
