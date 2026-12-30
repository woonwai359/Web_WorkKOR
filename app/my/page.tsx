"use client";

import Link from "next/link";
import { useState } from "react";
import { api, EVENT_LABEL, formatTime, useApi, type MyData, type User } from "../_components/api";
import Mascot from "../_components/Mascot";
import { Scale, TimeRing } from "../_components/Motion";
import StageCard from "../_components/stage";
import { Notice, PageTitle, RequireUser } from "../_components/ui";

function Receipt({ locker, in: first, out, readings }: NonNullable<MyData["receipt"]>) {
  const max = Math.max(first, ...readings, 1);
  const points = (readings.length > 1 ? readings : [first, readings[0] ?? first])
    .map((g, i, all) => `${(i / (all.length - 1)) * 200},${48 - (g / max) * 44}`)
    .join(" ");
  const kg = (g: number) => `${(g / 1000).toFixed(2)} kg`;

  return (
    <div className="card">
      <h2 className="font-bold">ใบเสร็จน้ำหนัก · ช่อง {locker}</h2>
      <p className="text-sm">
        ฝาก {kg(first)}
        {out !== null && ` · รับคืน ${kg(out)} ${Math.abs(out - first) <= 50 ? "(ครบ)" : "(ไม่ตรง)"}`}
      </p>
      <Scale grams={out ?? readings[readings.length - 1] ?? first} />
      <svg viewBox="0 0 200 50" className="mt-2 w-full" role="img" aria-label="กราฟน้ำหนักระหว่างฝาก">
        <polyline points={points} pathLength="1" fill="none" stroke="currentColor" strokeWidth="2" className="draw-line text-brand" />
      </svg>
    </div>
  );
}

function Content({ user }: { user: User }) {
  const { data, error, reload } = useApi<MyData>("/booking", 5000);
  const [hasFace, setHasFace] = useState(user.has_face);
  const [message, setMessage] = useState("");

  async function decide(id: number, allow: boolean) {
    try {
      await api(`/booking/approvals/${id}`, "POST", { allow });
      setMessage("");
    } catch (e) {
      setMessage((e as Error).message);
    }
    await reload().catch(() => {});
  }

  async function deleteFace() {
    if (!window.confirm("ลบข้อมูลใบหน้า? ต้องลงทะเบียนใหม่ก่อนฝากของครั้งต่อไป")) return;
    try {
      await api("/face", "DELETE");
      setHasFace(false);
      setMessage("");
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function cancel() {
    if (!window.confirm("ยกเลิกการจองตู้นี้?")) return;
    try {
      await api("/booking", "DELETE");
      setMessage("");
    } catch (e) {
      setMessage((e as Error).message);
    }
    await reload().catch(() => {});
  }

  const booking = data?.booking;

  return (
    <div className="space-y-4">
      <Notice text={error} />
      {booking && !booking.admin_only && !booking.need_email && <StageCard booking={booking} />}

      {data?.approvals.map((a) => (
        <div key={a.id} className="card border-amber-300">
          <p className="font-bold">มีคนขอรับของแทนคุณ</p>
          <p className="mb-2 text-sm text-muted">กรอก PIN ถูกต้อง เมื่อ {formatTime(a.at)}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.photo} alt="ภาพผู้ขอรับของ" className="mx-auto mb-3 max-h-60 rounded-lg" />
          <div className="flex justify-center gap-3">
            <button className="btn" onClick={() => decide(a.id, true)}>
              อนุญาต
            </button>
            <button className="btn-soft" onClick={() => decide(a.id, false)}>
              ปฏิเสธ
            </button>
          </div>
        </div>
      ))}

      {data && data.alerts.length > 0 && (
        <div className="card">
          <h2 className="font-bold">การแจ้งเตือน</h2>
          <ul className="divide-y divide-line text-sm">
            {data.alerts.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  ช่อง {a.locker} · {a.message}
                </span>
                <span className="text-muted">{formatTime(a.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        {!data ? (
          <p className="text-muted">กำลังโหลด…</p>
        ) : booking?.stage === "reserved" ? (
          <button type="button" className="btn-soft w-full !text-rose-700" onClick={cancel}>
            ยกเลิกการจอง
          </button>
        ) : booking ? (
          <>
            <p className="text-xl font-bold">ช่อง {booking.locker}</p>
            <p className="text-sm text-muted">{booking.location}</p>
            <TimeRing start={booking.started_at} expires={booking.expires_at} />
            <p className="text-sm text-muted">
              ฝากเมื่อ {formatTime(booking.started_at)} · ครบกำหนด {formatTime(booking.expires_at)}
            </p>
            <p className="text-sm">
              ประตู: {booking.door_closed === null ? "ยังไม่มีข้อมูลจากตู้" : booking.door_closed ? "ปิดสนิท" : "เปิดอยู่"}
              {booking.weight !== null && ` · น้ำหนัก ${(booking.weight / 1000).toFixed(2)} kg`}
            </p>
            {booking.locked_until && <Notice text={`ช่องถูกล็อกถึง ${formatTime(booking.locked_until)}`} />}
            {booking.admin_only && <Notice text="ช่องถูกล็อก ต้องให้ผู้ดูแลเปิดให้เท่านั้น" />}
            <div className="mt-3 flex flex-wrap gap-3">
              <Link href="/retrieve" className="btn">
                รับของ
              </Link>
              <Link href="/forgot-pin" className="btn-soft">
                ตั้ง PIN ใหม่
              </Link>
            </div>
          </>
        ) : (
          <>
            <Mascot mood="sleep" className="mb-2 w-28" />
            <p className="mb-3">ตู้ยังว่างอยู่ น้องตู้รอรับฝากครับ</p>
            <Link href="/deposit" className="btn">
              ฝากของ
            </Link>
          </>
        )}
      </div>

      {data?.receipt && <Receipt {...data.receipt} />}

      <div className="card">
        <h2 className="font-bold">ประวัติล่าสุด</h2>
        {data?.events.length === 0 && <p className="text-sm text-muted">ยังไม่มีประวัติ</p>}
        <ul className="divide-y divide-line text-sm">
          {data?.events.map((e) => (
            <li key={e.id} className="flex justify-between gap-3 py-2">
              <span>
                {EVENT_LABEL[e.type] ?? e.type} · ช่อง {e.locker}
              </span>
              <span className="text-muted">{formatTime(e.at)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h2 className="font-bold">ข้อมูลใบหน้า</h2>
        <p className="mb-3 text-sm text-muted">{hasFace ? "ลงทะเบียนแล้ว" : "ยังไม่ได้ลงทะเบียน"}</p>
        <Notice text={message} />
        <div className="flex flex-wrap gap-3">
          <Link href="/register" className="btn-soft">
            {hasFace ? "สแกนใหม่" : "ลงทะเบียน"}
          </Link>
          {hasFace && (
            <button className="btn-soft" onClick={deleteFace}>
              ลบข้อมูลใบหน้า
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MyLocker() {
  return (
    <div className="mx-auto max-w-lg">
      <PageTitle icon="user" title="ตู้ของฉัน" sub="สถานะของที่ฝาก และประวัติการใช้งาน" />
      <RequireUser>{(user) => <Content user={user} />}</RequireUser>
    </div>
  );
}
