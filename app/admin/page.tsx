"use client";

import Link from "next/link";
import { EVENT_LABEL, formatTime } from "../_components/api";
import { Icon } from "../_components/icons";
import { CountUp } from "../_components/Motion";
import { Led } from "../_components/ui";
import { Title, useAdmin } from "./_components/shared";

export default function Overview() {
  const { data, pending } = useAdmin();
  if (!data) return pending;

  const open = data.alerts.filter((a) => !a.resolved);
  const stats = [
    ["ช่องทั้งหมด", data.lockers.length, "bg-blue-50"],
    ["ว่าง", data.lockers.filter((l) => l.light === "green").length, "bg-emerald-50"],
    ["มีคนใช้", data.lockers.filter((l) => l.status === "occupied").length, "bg-rose-50"],
    ["มีปัญหา", data.lockers.filter((l) => l.light === "yellow" || l.light === "alarm").length, "bg-amber-50"],
    ["เกินเวลา", data.lockers.filter((l) => l.overdue).length, "bg-amber-50"],
  ] as const;

  return (
    <>
      <Title text="ภาพรวม" sub="อัปเดตอัตโนมัติทุก 5 วินาที">
        <span className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-sm">
          <Led light={data.device.online ? "green" : "off"} />
          ตู้ ESP32: {data.device.online ? "ออนไลน์" : data.device.seen ? `ติดต่อล่าสุด ${formatTime(data.device.seen)}` : "ยังไม่เคยเชื่อมต่อ"}
        </span>
      </Title>

      {open.some((a) => a.level === "urgent" && !a.acknowledged) && (
        <Link href="/admin/alerts" role="alert" className="alarm-box mb-4 flex items-center gap-3 rounded-2xl border-2 border-rose-600 bg-rose-100 p-4 font-bold text-rose-900">
          <Icon name="bell" className="ring-bell h-7 w-7" />
          มีการแจ้งเตือนด่วน กดเพื่อดู
        </Link>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map(([label, value, color], i) => (
          <div key={label} className={`lift pop rounded-2xl border border-line p-4 text-center ${color}`} style={{ animationDelay: `${i * 60}ms` }}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-4xl font-bold">
              <CountUp value={value} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 font-bold">แจ้งเตือนค้างอยู่ ({open.length})</h2>
          {open.length === 0 && <p className="text-sm text-muted">ไม่มีรายการค้าง</p>}
          <ul className="divide-y divide-line text-sm">
            {open.slice(0, 5).map((a) => (
              <li key={a.id} className="py-2">
                <b className={a.level === "urgent" ? "text-rose-700" : "text-amber-700"}>{a.level === "urgent" ? "ด่วน" : "เตือน"}</b> · {a.locker} · {a.message}
              </li>
            ))}
          </ul>
          <Link href="/admin/alerts" className="text-sm font-bold text-brand underline">
            ดูทั้งหมด
          </Link>
        </section>
        <section className="card">
          <h2 className="mb-2 font-bold">เหตุการณ์ล่าสุด</h2>
          {data.events.length === 0 && <p className="text-sm text-muted">ยังไม่มีเหตุการณ์</p>}
          <ul className="divide-y divide-line text-sm">
            {data.events.slice(0, 6).map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span>
                  {EVENT_LABEL[e.type] ?? e.type} · {e.locker}
                </span>
                <span className="shrink-0 text-muted">{formatTime(e.at)}</span>
              </li>
            ))}
          </ul>
          <Link href="/admin/history" className="text-sm font-bold text-brand underline">
            ดูประวัติทั้งหมด
          </Link>
        </section>
      </div>
    </>
  );
}
