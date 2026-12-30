"use client";

import { useState } from "react";
import { EVENT_LABEL, formatTime } from "../../_components/api";
import { RESULT, Title, useAdmin, type AdminEvent } from "../_components/shared";

// ส่งออกเป็นไฟล์ CSV เปิดใน Excel ได้ ใส่ BOM ให้อ่านภาษาไทยถูก
function download(events: AdminEvent[]) {
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
  const rows = [["เวลา", "ช่อง", "ผู้ใช้", "เหตุการณ์", "ผลลัพธ์", "เหตุผล"], ...events.map((e) => [formatTime(e.at), e.locker, e.user ?? "ตู้", EVENT_LABEL[e.type] ?? e.type, RESULT[e.type] ?? "สำเร็จ", e.reason ?? ""])];
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "smart-locker-history.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function History() {
  const empty = { location: "", locker: "", user: "", from: "", to: "" };
  const [filter, setFilter] = useState(empty);
  const { data, pending, notices } = useAdmin(new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString());
  if (!data) return pending;

  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFilter({ ...filter, [key]: e.target.value });

  return (
    <>
      <Title text="ประวัติ" sub={`${data.events.length} รายการ (สูงสุด 200)`}>
        <div className="flex gap-2">
          <button type="button" className="btn-soft" onClick={() => setFilter(empty)}>
            ล้างตัวกรอง
          </button>
          <button type="button" className="btn" disabled={!data.events.length} onClick={() => download(data.events)}>
            ส่งออก CSV
          </button>
        </div>
      </Title>
      {notices}
      <div className="card mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <select className="field" aria-label="สถานที่" value={filter.location} onChange={set("location")}>
          <option value="">ทุกสถานที่</option>
          {data.locations.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select className="field" aria-label="ช่อง" value={filter.locker} onChange={set("locker")}>
          <option value="">ทุกช่อง</option>
          {data.lockers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <input className="field" aria-label="อีเมลผู้ใช้" placeholder="อีเมลผู้ใช้" value={filter.user} onChange={set("user")} />
        <input className="field" type="date" aria-label="ตั้งแต่วันที่" value={filter.from} onChange={set("from")} />
        <input className="field" type="date" aria-label="ถึงวันที่" value={filter.to} onChange={set("to")} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-2xl text-left text-sm">
          <thead className="text-muted">
            <tr>
              {["เวลา", "ช่อง", "ผู้ใช้", "เหตุการณ์", "ผลลัพธ์"].map((h) => (
                <th key={h} className="py-2 pr-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.events.map((e) => (
              <tr key={e.id} className="border-t border-line">
                <td className="py-2 pr-3 whitespace-nowrap">{formatTime(e.at)}</td>
                <td className="pr-3">{e.locker}</td>
                <td className="pr-3">{e.user ?? "ตู้"}</td>
                <td className="pr-3">
                  {EVENT_LABEL[e.type] ?? e.type}
                  {e.reason ? `: ${e.reason}` : ""}
                </td>
                <td className="font-bold">{RESULT[e.type] ?? "สำเร็จ"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.events.length === 0 && <p className="py-3 text-center text-muted">ไม่พบรายการ</p>}
      </div>
    </>
  );
}
