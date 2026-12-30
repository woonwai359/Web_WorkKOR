"use client";

import { useState } from "react";
import { Title, useAdmin, type AdminLocker, type Place } from "../_components/shared";

type Send = (path: string, method?: string, body?: unknown, success?: string) => Promise<boolean>;
const BLANK = { name: "", address: "", latitude: "", longitude: "", price: "0" };

function LocationForm({ place, lockers, send }: { place?: Place; lockers: AdminLocker[]; send: Send }) {
  const [form, setForm] = useState(
    place ? { name: place.name, address: place.address, latitude: String(place.latitude ?? ""), longitude: String(place.longitude ?? ""), price: String(place.price_per_hour) } : BLANK,
  );
  const [number, setNumber] = useState("");
  const mine = place ? lockers.filter((l) => l.name.startsWith(`${place.name} · `)) : [];

  const field = (key: keyof typeof BLANK, label: string, type = "text", required = false) => (
    <label className="text-sm font-bold">
      {label}
      <input className="field mt-1 font-normal" type={type} step="any" required={required} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { name: form.name, address: form.address, latitude: form.latitude || null, longitude: form.longitude || null };
    const ok = await send(place ? `/admin/locations/${place.id}` : "/admin/locations", "POST", body);
    if (ok && place) await send(`/admin/locations/${place.id}/price`, "POST", { price_per_hour: Number(form.price) });
    if (ok && !place) setForm(BLANK);
  }

  return (
    <section className="card">
      <h2 className="mb-3 text-lg font-bold">{place ? place.name : "เพิ่มจุดตั้งตู้ใหม่"}</h2>
      <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
        {field("name", "ชื่อจุดตั้งตู้", "text", true)}
        {field("address", "ที่อยู่ / รายละเอียด", "text", true)}
        {field("latitude", "ละติจูด (ใส่เพื่อแสดงแผนที่)", "number")}
        {field("longitude", "ลองจิจูด", "number")}
        {place && field("price", "ค่าบริการต่อชั่วโมง (บาท)", "number")}
        <button className="btn self-end">{place ? "บันทึก" : "เพิ่มจุดตั้งตู้"}</button>
      </form>

      {place && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="mb-2 text-sm font-bold">ช่องในจุดนี้ (กดเพื่อลบช่องที่ยังไม่เคยใช้)</p>
          <div className="flex flex-wrap gap-2">
            {mine.map((l) => {
              const no = l.name.slice(place.name.length + 3);
              return (
                <button key={l.id} type="button" className="btn-soft !min-h-9 text-sm" aria-label={`ลบช่อง ${no}`} onClick={() => window.confirm(`ลบช่อง ${no}?`) && send(`/admin/lockers/${l.id}`, "DELETE", undefined, "ลบช่องแล้ว")}>
                  {no} ×
                </button>
              );
            })}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send(`/admin/locations/${place.id}/lockers`, "POST", { number }, "เพิ่มช่องแล้ว")) setNumber("");
            }}
          >
            <input className="field" aria-label="เลขช่องใหม่" placeholder="เลขช่องใหม่ เช่น A9" maxLength={10} value={number} onChange={(e) => setNumber(e.target.value)} required />
            <button className="btn shrink-0">เพิ่มช่อง</button>
          </form>
          {mine.length === 0 && (
            <button type="button" className="btn-soft mt-3 !text-rose-700" onClick={() => window.confirm(`ลบจุดตั้งตู้ ${place.name}?`) && send(`/admin/locations/${place.id}`, "DELETE", undefined, "ลบจุดตั้งตู้แล้ว")}>
              ลบจุดตั้งตู้นี้
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default function Locations() {
  const { data, pending, notices, send } = useAdmin();
  if (!data) return pending;

  return (
    <>
      <Title text="จุดตั้งตู้" sub="แก้ชื่อ ที่อยู่ พิกัด ค่าบริการ และจัดการช่อง" />
      {notices}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {data.locations.map((p) => (
          <LocationForm key={p.id} place={p} lockers={data.lockers} send={send} />
        ))}
        <LocationForm lockers={data.lockers} send={send} />
      </div>
    </>
  );
}
