"use client";

import { useState } from "react";
import { formatTime } from "../../_components/api";
import { Title, useAdmin } from "../_components/shared";

export default function Alerts() {
  const { data, pending, notices, send } = useAdmin();
  const [showDone, setShowDone] = useState(false);
  if (!data) return pending;

  const list = data.alerts.filter((a) => a.resolved === showDone);

  return (
    <>
      <Title text="การแจ้งเตือน">
        <div className="flex gap-2">
          {([false, true] as const).map((done) => (
            <button key={String(done)} type="button" aria-pressed={showDone === done} onClick={() => setShowDone(done)} className="btn-soft aria-pressed:!bg-tint">
              {done ? "แก้ไขแล้ว" : "ค้างอยู่"} ({data.alerts.filter((a) => a.resolved === done).length})
            </button>
          ))}
        </div>
      </Title>
      {notices}
      {list.length === 0 && <p className="card text-center text-muted">ไม่มีรายการ</p>}
      <ul className="space-y-3">
        {list.map((a) => (
          <li key={a.id} className={`card pop flex flex-wrap items-center justify-between gap-3 border-l-8 ${a.level === "urgent" ? "!border-l-rose-500" : "!border-l-amber-400"}`}>
            <div>
              <p className="font-bold">
                <span className={a.level === "urgent" ? "text-rose-700" : "text-amber-700"}>{a.level === "urgent" ? "ด่วน" : "เตือน"}</span> · {a.message}
              </p>
              <p className="text-sm text-muted">
                {a.locker} · {formatTime(a.at)}
              </p>
            </div>
            {!a.resolved && (
              <div className="flex gap-2">
                <button className="btn-soft" disabled={a.acknowledged} onClick={() => send(`/admin/alerts/${a.id}`, "POST", { action: "acknowledge" }, "รับทราบแล้ว")}>
                  {a.acknowledged ? "รับทราบแล้ว" : "รับทราบ"}
                </button>
                <button className="btn" onClick={() => send(`/admin/alerts/${a.id}`, "POST", { action: "resolve" }, "ปิดรายการแล้ว")}>
                  แก้ไขแล้ว
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
