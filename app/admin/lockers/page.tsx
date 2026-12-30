"use client";

import { useEffect, useRef, useState } from "react";
import { api, formatTime, useApi, type User } from "../../_components/api";
import FaceScan from "../../_components/FaceScan";
import PasswordInput from "../../_components/PasswordInput";
import { Led, LIGHT } from "../../_components/ui";
import { kg, Title, useAdmin, type AdminLocker } from "../_components/shared";

function Detail({ locker, me, send, onOpened, close }: { locker: AdminLocker; me: User; send: (path: string, method?: string, body?: unknown, success?: string) => Promise<boolean>; onOpened: () => void; close: () => void }) {
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [face, setFace] = useState(false);
  const path = `/admin/lockers/${locker.id}`;
  const panel = useRef<HTMLElement>(null);

  // จอแคบแผงนี้อยู่ใต้รายการช่อง จึงเลื่อนมาให้เห็น
  useEffect(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), []);

  async function emergency(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(`เปิดช่อง ${locker.name}? การจองของช่องนี้จะสิ้นสุดทันที`)) return;
    if (await send(`${path}/open`, "POST", { reason, password }, "ส่งคำสั่งเปิดและบันทึกประวัติแล้ว")) {
      setReason("");
      setPassword("");
    }
  }

  return (
    <aside ref={panel} className="card pop h-fit" aria-label={`รายละเอียด ${locker.name}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Led light={locker.light} className="h-4 w-4" />
          {locker.name}
        </h2>
        <button type="button" onClick={close} className="btn-soft !min-h-9 !px-3 text-sm">
          ปิด
        </button>
      </div>
      <dl className="my-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {[
          ["สถานะ", `${LIGHT[locker.light].label}${locker.overdue ? " (เกินเวลา)" : ""}`],
          ["ผู้ฝาก", locker.user ?? "-"],
          ["ฝากเมื่อ", locker.started_at ? formatTime(locker.started_at) : "-"],
          ["ในตู้", locker.has_item === null ? "ยังไม่มีข้อมูลจากตู้" : locker.has_item ? "มีของ" : "ไม่มีของ"],
          ["น้ำหนัก", kg(locker.weight)],
          ["ประตู", locker.door_closed === null ? "ยังไม่มีข้อมูลจากตู้" : locker.door_closed ? "ปิดสนิท" : "เปิดอยู่"],
        ].map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="font-bold break-all">{value}</dd>
          </div>
        ))}
      </dl>

      <button type="button" className="btn-soft w-full" disabled={!!locker.user} onClick={() => send(`${path}/maintenance`, "POST", undefined, "เปลี่ยนสถานะแล้ว")}>
        {locker.status === "out_of_service" ? "เปิดใช้งานช่อง" : "ปิดซ่อมช่อง"}
      </button>

      <form onSubmit={emergency} className="mt-4 space-y-2 border-t border-line pt-3">
        <h3 className="font-bold text-rose-700">เปิดช่องฉุกเฉิน</h3>
        <input className="field" aria-label="เหตุผล" placeholder="เหตุผลที่เปิด (บังคับ)" maxLength={200} required value={reason} onChange={(e) => setReason(e.target.value)} />
        {me.has_password ? (
          <>
            <PasswordInput aria-label="รหัสผ่านผู้ดูแล" placeholder="ยืนยันรหัสผ่านของคุณ" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="btn w-full !bg-rose-600" disabled={!reason.trim() || !password}>
              เปิดช่อง
            </button>
          </>
        ) : (
          <p className="text-sm text-muted">บัญชีนี้ไม่มีรหัสผ่าน ให้ยืนยันด้วยใบหน้า หรือตั้งรหัสผ่านจาก &quot;ลืมรหัสผ่าน&quot;</p>
        )}
        {me.has_face &&
          (face ? (
            <FaceScan
              action="สแกนและเปิดช่อง"
              onDone={async (descriptor) => {
                await api(`${path}/open`, "POST", { reason, descriptor });
                setFace(false);
                setReason("");
                onOpened();
              }}
            />
          ) : (
            <button type="button" className="btn-soft w-full" disabled={!reason.trim()} onClick={() => setFace(true)}>
              ยืนยันด้วยใบหน้าแทน
            </button>
          ))}
      </form>
    </aside>
  );
}

export default function Lockers() {
  const { data, pending, notices, send, reload, setDone } = useAdmin();
  const { data: me } = useApi<{ user: User }>("/me");
  const [selected, setSelected] = useState<number | null>(null);
  if (!data || !me) return pending;

  const current = data.lockers.find((l) => l.id === selected);

  return (
    <>
      <Title text="ช่องตู้" sub="กดช่องเพื่อดูรายละเอียดและสั่งงาน" />
      {notices}
      <div className={`grid gap-4 ${current ? "lg:grid-cols-[1fr_22rem]" : ""}`}>
        <div className="space-y-4">
          {data.locations.map((place) => (
            <section key={place.id} className="card">
              <h2 className="mb-2 font-bold">{place.name}</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {data.lockers
                  .filter((l) => l.location_id === place.id)
                  .map((l) => (
                    <button key={l.id} type="button" onClick={() => setSelected(l.id)} aria-pressed={selected === l.id} className={`lift cursor-pointer rounded-xl border p-3 text-center aria-pressed:ring-3 aria-pressed:ring-brand ${LIGHT[l.light].box}`}>
                      <Led light={l.light} />
                      <b className="block">{l.number}</b>
                      <span className="block text-xs">
                        {LIGHT[l.light].label}
                        {l.overdue ? " · เกินเวลา" : ""}
                      </span>
                    </button>
                  ))}
              </div>
            </section>
          ))}
        </div>
        {current && (
          <Detail
            key={current.id}
            locker={current}
            me={me.user}
            send={send}
            close={() => setSelected(null)}
            onOpened={() => {
              setDone("ส่งคำสั่งเปิดและบันทึกประวัติแล้ว");
              reload().catch(() => {});
            }}
          />
        )}
      </div>
    </>
  );
}
