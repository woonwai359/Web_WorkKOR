"use client";

import { useState } from "react";
import { MAX_SHELVES, useCabinets } from "../_components/Cabinets";
import InlineText from "../_components/InlineText";
import { Title, useAdmin, type AdminLocker, type Place } from "../_components/shared";

type Send = (path: string, method?: string, body?: unknown, success?: string) => Promise<boolean>;

/** ชื่อ ที่อยู่ พิกัด ราคา กดแล้วแก้ได้ตรงนั้น */
function Details({ place, send }: { place: Place; send: Send }) {
  const save = (change: Partial<Record<"name" | "address" | "latitude" | "longitude", string | null>>) =>
    send(`/admin/locations/${place.id}`, "POST", { name: place.name, address: place.address, latitude: place.latitude, longitude: place.longitude, ...change });
  const coordinates = place.latitude !== null && place.longitude !== null ? `${place.latitude}, ${place.longitude}` : "";

  return (
    <div className="space-y-1">
      <h2>
        <InlineText label="ชื่อจุดตั้งตู้" required value={place.name} className="text-lg font-bold" onSave={(name) => save({ name })} />
      </h2>
      <p className="text-sm">
        <InlineText label="ที่อยู่" required value={place.address} onSave={(address) => save({ address })} />
      </p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        <span>
          พิกัด:{" "}
          <InlineText
            label="พิกัด (ละติจูด, ลองจิจูด)"
            placeholder="ใส่เพื่อแสดงแผนที่ เช่น 18.79, 98.98"
            value={coordinates}
            onSave={(text) => {
              const [latitude = null, longitude = null] = text ? text.split(/[,\s]+/) : [];
              return save({ latitude, longitude });
            }}
          />
        </span>
        <span>
          ค่าบริการ: <InlineText label="ค่าบริการต่อชั่วโมง" type="number" required value={String(place.price_per_hour)} onSave={(price) => send(`/admin/locations/${place.id}/price`, "POST", { price_per_hour: Number(price) })} /> บาท/ชม.
        </span>
      </p>
    </div>
  );
}

function PlaceCard({ place, mine, picture, send }: { place: Place; mine: AdminLocker[]; picture: React.ReactNode; send: Send }) {
  const [number, setNumber] = useState("");
  const setShelves = (shelves: number) => send("/admin/layout", "POST", { locations: [{ id: place.id, shelves }] }, "ปรับจำนวนชั้นแล้ว");

  return (
    <section className="card" aria-label={place.name}>
      <Details place={place} send={send} />
      <div className="my-3">{picture}</div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold">{place.shelves} ชั้น</span>
        <button type="button" className="btn-soft !min-h-9 !px-3" disabled={place.shelves >= MAX_SHELVES} onClick={() => setShelves(place.shelves + 1)}>
          + เพิ่มชั้น
        </button>
        <button type="button" className="btn-soft !min-h-9 !px-3" disabled={place.shelves <= 1 || mine.some((l) => l.shelf === place.shelves)} onClick={() => setShelves(place.shelves - 1)}>
          − ลดชั้นล่างสุด
        </button>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send(`/admin/locations/${place.id}/lockers`, "POST", { number }, "เพิ่มช่องแล้ว")) setNumber("");
          }}
        >
          <input className="field !min-h-9 !w-28 !py-1" aria-label="เลขช่องใหม่" placeholder="เลขช่องใหม่" maxLength={10} value={number} onChange={(e) => setNumber(e.target.value)} required />
          <button className="btn !min-h-9 !px-3 !py-1">เพิ่มช่อง</button>
        </form>
        <button
          type="button"
          className="btn-soft ml-auto !min-h-9 !px-3 !text-rose-700"
          onClick={() => window.confirm(`ลบจุดตั้งตู้ "${place.name}" พร้อมช่องทั้งหมด ${mine.length} ช่อง?\nประวัติการใช้งานจะยังเก็บไว้`) && send(`/admin/locations/${place.id}`, "DELETE", undefined, "ลบจุดตั้งตู้แล้ว")}
        >
          ลบจุดนี้
        </button>
      </div>
    </section>
  );
}

function NewPlace({ send }: { send: Send }) {
  const [form, setForm] = useState({ name: "", address: "" });
  return (
    <form
      className="card grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send("/admin/locations", "POST", form, "เพิ่มจุดตั้งตู้แล้ว ลากช่องมาวางได้เลย")) setForm({ name: "", address: "" });
      }}
    >
      {(
        [
          ["name", "ชื่อจุดตั้งตู้ใหม่"],
          ["address", "ที่อยู่ / รายละเอียด"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="text-sm font-bold">
          {label}
          <input className="field mt-1 font-normal" required maxLength={100} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        </label>
      ))}
      <button className="btn">เพิ่มจุดตั้งตู้</button>
    </form>
  );
}

function Editor({ locations, lockers, send }: { locations: Place[]; lockers: AdminLocker[]; send: Send }) {
  const { cabinet, overlay, selected, clear } = useCabinets(lockers, (moves) => send("/admin/layout", "POST", { lockers: moves }, "ย้ายช่องแล้ว"));

  return (
    <>
      <p className="mb-3 rounded-xl bg-tint px-3 py-2 text-sm">
        {selected ? (
          <span className="flex flex-wrap items-center gap-2">
            เลือกช่อง <b>{selected.number}</b> อยู่ กดตำแหน่งที่จะย้ายไป
            <button type="button" className="btn-soft !min-h-8 !px-3 !py-0" onClick={clear}>
              ยกเลิก
            </button>
            <button
              type="button"
              className="btn-soft !min-h-8 !px-3 !py-0 !text-rose-700"
              onClick={async () => {
                if (window.confirm(`ลบช่อง ${selected.number}? ประวัติการใช้งานจะยังเก็บไว้`) && (await send(`/admin/lockers/${selected.id}`, "DELETE", undefined, "ลบช่องแล้ว"))) clear();
              }}
            >
              ลบช่องนี้
            </button>
          </span>
        ) : (
          "ลากช่องไปวางชั้นหรือจุดอื่นได้ วางทับช่องอื่นเพื่อสลับกัน หรือกดช่องแล้วกดตำแหน่งปลายทาง ข้อความที่มีเส้นประกดแก้ได้เลย"
        )}
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {locations.map((p) => (
          <PlaceCard key={p.id} place={p} mine={lockers.filter((l) => l.location_id === p.id)} picture={cabinet(p)} send={send} />
        ))}
      </div>
      {overlay}
    </>
  );
}

export default function Locations() {
  const { data, pending, notices, send } = useAdmin();
  if (!data) return pending;

  return (
    <>
      <Title text="จุดตั้งตู้" sub="จัดวางตู้ แก้ชื่อ ที่อยู่ พิกัด และค่าบริการ" />
      {notices}
      <Editor locations={data.locations} lockers={data.lockers} send={send} />
      <div className="mt-4">
        <NewPlace send={send} />
      </div>
    </>
  );
}
