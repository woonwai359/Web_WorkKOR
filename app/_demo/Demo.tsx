"use client";

import { useState } from "react";
import { api, DEMO } from "../_components/api";
import { Notice } from "../_components/ui";
import { ACCOUNTS, resetDemo } from "./backend";

/** ปุ่มเข้าใช้ทันทีด้วยบัญชีทดลอง */
export function DemoLogin({ admin = false }: { admin?: boolean }) {
  const [error, setError] = useState("");
  if (!DEMO) return null;

  const enter = (email: string, to: string) =>
    api("/login", "POST", { email })
      .then(() => window.location.assign(to))
      .catch((e: Error) => setError(e.message));

  return (
    <div className="space-y-2 text-center">
      <Notice text={error} />
      {!admin && (
        <>
          <button type="button" className="btn w-full" onClick={() => enter(ACCOUNTS.user, "/")}>
            ลองเป็นผู้ใช้
          </button>
          <button type="button" className="btn-soft w-full" onClick={() => enter(ACCOUNTS.friend, "/my")}>
            ลองเป็นเพื่อน (ฝากช่อง A2 อยู่ PIN 1234)
          </button>
        </>
      )}
      <button type="button" className={`${admin ? "btn" : "btn-soft"} w-full`} onClick={() => enter(ACCOUNTS.admin, "/admin")}>
        ลองเป็นผู้ดูแล
      </button>
      <p className="text-xs text-muted">หรือกรอกเอง รหัสผ่านอะไรก็ได้ ระบบไม่เก็บ</p>
    </div>
  );
}

/** ป้ายบอกว่าเป็นโหมดทดลอง และปุ่มล้างข้อมูล */
export function DemoBadge() {
  if (!DEMO) return null;

  function restart() {
    if (!window.confirm("ล้างข้อมูลทดลองในเครื่องนี้ แล้วเริ่มใหม่?")) return;
    resetDemo();
    window.location.assign("/");
  }

  return (
    <aside aria-label="โหมดทดลอง" className="fixed right-3 bottom-24 z-40 flex items-center gap-2 rounded-full border border-amber-300 bg-amber-100 py-1 pr-1 pl-3 text-xs font-bold text-amber-900 shadow-md lg:bottom-3">
      โหมดทดลอง · ข้อมูลอยู่ในเครื่องนี้
      <button type="button" onClick={restart} className="cursor-pointer rounded-full bg-white px-3 py-1">
        เริ่มใหม่
      </button>
    </aside>
  );
}
