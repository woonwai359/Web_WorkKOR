"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatTime, type MyData } from "./api";
import { Icon } from "./icons";
import { isFilling } from "./stage";

type Item = { key: string; title: string; text: string; href: string };

/** สิ่งที่เจ้าของต้องทำตอนนี้ แยกตามตู้ที่จอง */
export function todo(data: MyData | undefined): Item[] {
  const b = data?.booking;
  if (!b) return [];
  const items: Item[] = [];
  const add = (key: string, title: string, text: string, href: string) => items.push({ key: `${key}:${b.locker}:${b.stage_until ?? ""}`, title, text, href });
  if (b.admin_only) add("admin", `ตู้ ${b.locker} ถูกล็อก`, "ต้องให้ผู้ดูแลเปิดให้", "/my");
  else if (b.need_email) add("email", `ตู้ ${b.locker} ต้องยืนยันทางอีเมล`, "กด PIN ผิดครบ 5 ครั้ง", "/retrieve");
  else if (b.stage === "requested") add("scan", `ตู้ ${b.locker} รอสแกนใบหน้า`, "มีคนกด PIN ที่ตู้เพื่อเอาของออก ถ้าเป็นคุณ กดเพื่อสแกน", "/retrieve");
  else if (b.stage === "approved") add("open", `ตู้ ${b.locker} พร้อมเปิด`, "กดเปิดที่ตู้ได้เลย", "/retrieve");
  else if (b.stage === "leaving") add("close", `ตู้ ${b.locker} เปิดแล้ว หยิบของได้`, "หยิบของให้หมด แล้วกดปุ่ม * ที่ตู้เพื่อปิด", "/retrieve");
  else if (isFilling(b)) add("close", `ตู้ ${b.locker} เปิดแล้ว ใส่ของได้`, "ใส่ของเสร็จแล้วกดปุ่ม * ที่ตู้เพื่อปิด", "/my");
  else if (b.stage === "reserved") add("pin", `ไปกด PIN ที่ตู้ ${b.locker}`, "ก่อนหมดเวลาจอง", "/my");
  for (const a of data.approvals) items.push({ key: `approval:${a.id}`, title: `มีคนขอรับของแทนที่ตู้ ${b.locker}`, text: "ดูรูปแล้วเลือกอนุญาตหรือปฏิเสธ", href: "/my" });
  return items;
}

/** กระดิ่งแจ้งเตือน และข้อความเด้งเมื่อมีเรื่องใหม่ */
export default function Bell({ data }: { data: MyData | undefined }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<Item | null>(null);
  const known = useRef<Set<string> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const items = todo(data);
  const keys = items.map((i) => i.key).join("|");

  useEffect(() => {
    if (!data) return;
    const fresh = items.find((i) => !known.current?.has(i.key));
    // เด้งเฉพาะเรื่องที่ต้องรีบทำ ที่เหลือดูได้ในกระดิ่ง
    if (fresh && /^(scan|email|approval|open|close)/.test(fresh.key)) {
      setToast(fresh);
      navigator.vibrate?.(200);
    }
    setToast((shown) => (shown && !items.some((i) => i.key === shown.key) ? null : shown)); // เรื่องที่ทำเสร็จแล้วหายไปเอง
    known.current = new Set(items.map((i) => i.key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, !data]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button type="button" className="btn-soft relative !px-3" aria-expanded={open} aria-label={`การแจ้งเตือน${items.length ? ` ${items.length} เรื่องที่ต้องทำ` : ""}`} onClick={() => setOpen(!open)}>
        <Icon name="bell" className={`h-6 w-6 ${items.length ? "ring-bell" : ""}`} />
        {items.length > 0 && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-xs text-white">{items.length}</span>}
      </button>

      {open && (
        <div className="pop fixed inset-x-3 top-20 z-40 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-white p-3 shadow-lg sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80">
          <p className="font-bold">การแจ้งเตือน</p>
          {items.map((i) => (
            <Link key={i.key} href={i.href} onClick={() => setOpen(false)} className="mt-2 block rounded-xl border border-blue-400 bg-blue-50 p-3 text-blue-800">
              <b className="block">{i.title}</b>
              <span className="text-sm">{i.text}</span>
            </Link>
          ))}
          {!items.length && <p className="mt-1 text-sm text-muted">ไม่มีเรื่องที่ต้องทำตอนนี้</p>}
          {!!data?.alerts.length && (
            <ul className="mt-3 divide-y divide-line border-t border-line text-sm">
              {data.alerts.map((a) => (
                <li key={a.id} className="py-2">
                  ตู้ {a.locker} · {a.message}
                  <span className="block text-xs text-muted">{formatTime(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {toast && !open && (
        <div role="alert" className="pop fixed inset-x-3 top-20 z-40 flex items-center gap-3 rounded-2xl border-2 border-blue-500 bg-white p-4 shadow-xl sm:left-auto sm:w-96">
          <Icon name="bell" className="ring-bell h-7 w-7 text-blue-600" />
          <Link href={toast.href} onClick={() => setToast(null)} className="flex-1">
            <b className="block">{toast.title}</b>
            <span className="text-sm text-muted">{toast.text}</span>
          </Link>
          <button type="button" className="btn-soft !min-h-9 !px-3 text-sm" onClick={() => setToast(null)}>
            ปิด
          </button>
        </div>
      )}
    </div>
  );
}
