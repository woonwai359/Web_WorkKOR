"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import StageCard from "../_components/stage";
import HourPicker from "../_components/HourPicker";
import { api, useApi, type MyData } from "../_components/api";
import { Notice, PageTitle, LIGHT, PinPad, RequireUser, Steps, type Location } from "../_components/ui";

function Flow() {
  const { data: mine, reload } = useApi<MyData>("/booking", 5000);
  const { data: places, error: loadError } = useApi<{ data: Location[] }>("/locations", 5000);
  const [step, setStep] = useState(0);
  const [locker, setLocker] = useState<{ id: number; name: string; price: number } | null>(null);
  const [pin, setPin] = useState("");
  const [hours, setHours] = useState<number | null>(null);
  const [nudge, setNudge] = useState(0);
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const booking = mine?.booking;
  const chosen = useRef<number | null>(null);

  // กดเลือกช่องแล้วจองไว้ให้ก่อน (ไฟสีน้ำเงินทั้งบนเว็บและที่ตู้) ต่อเวลาเรื่อยๆ จนกว่าจะตั้ง PIN เสร็จหรือออกจากหน้า
  async function choose(next: { id: number; name: string; price: number } | null) {
    chosen.current = next?.id ?? null;
    setLocker(next);
    setError("");
    try {
      await api("/lockers/hold", next ? "POST" : "DELETE", next ? { locker_id: next.id } : undefined);
    } catch (e) {
      if (chosen.current !== next?.id) return;
      chosen.current = null;
      setLocker(null);
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    const timer = setInterval(() => {
      if (chosen.current && !document.hidden) api("/lockers/hold", "POST", { locker_id: chosen.current }).catch(() => {});
    }, 25_000);
    const leave = () => {
      if (!chosen.current) return;
      chosen.current = null;
      fetch("/api/lockers/hold", { method: "DELETE", keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", leave);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      if (chosen.current) api("/lockers/hold", "DELETE").catch(() => {});
      chosen.current = null;
    };
  }, []);

  // มาจากหน้าแรกโดยกดช่องไว้แล้ว
  const asked = useRef(false);
  useEffect(() => {
    if (!places || !mine || booking || asked.current) return;
    asked.current = true;
    const id = Number(new URLSearchParams(window.location.search).get("locker"));
    for (const p of places.data) for (const l of p.lockers) if (l.id === id && l.light === "green") choose({ id, name: `${p.name} · ${l.number}`, price: p.price_per_hour });
  }, [places, mine, booking]);

  // จองแล้ว: บอกให้ไปกดที่ตู้ พร้อมนับเวลา
  if (booking) {
    return (
      <>
        <Steps names={["เลือกช่อง", "ตั้ง PIN", "กด PIN ที่ตู้", "ใส่ของ"]} current={booking.stage === "reserved" ? 2 : 3} />
        <StageCard booking={booking}>
          <Link href="/my" className="btn mt-4">
            ไปที่ตู้ของฉัน
          </Link>
        </StageCard>
      </>
    );
  }

  async function confirm() {
    if (pin !== first) {
      setError("PIN ทั้งสองครั้งไม่ตรงกัน กรุณาตั้งใหม่");
      setPin("");
      setFirst("");
      return;
    }
    setBusy(true);
    try {
      await api("/bookings", "POST", { locker_id: locker!.id, pin, hours });
      chosen.current = null; // การจองจริงแทนที่การเลือกแล้ว
      setError("");
      await reload();
    } catch (e) {
      setError((e as Error).message);
      setPin("");
      setFirst("");
      setStep(0);
      choose(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Steps names={["เลือกช่อง", "ตั้ง PIN", "กด PIN ที่ตู้", "ใส่ของ"]} current={Math.min(step, 1)} />
      <div className="card text-center">
        <Notice text={error || loadError} />

        {step === 0 && (
          <>
            {places?.data.map((l) => (
              <fieldset key={l.id} className="mb-4">
                <legend className="mb-2 font-bold">{l.name}</legend>
                <div className="grid grid-cols-4 gap-2">
                  {l.lockers.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      disabled={k.light !== "green" && !k.mine}
                      aria-pressed={locker?.id === k.id}
                      onClick={() => choose(locker?.id === k.id ? null : { id: k.id, name: `${l.name} · ${k.number}`, price: l.price_per_hour })}
                      className={`min-h-14 cursor-pointer rounded-lg border py-1 disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:ring-3 aria-pressed:ring-brand ${LIGHT[k.light].box}`}
                    >
                      <b className="block">{k.number}</b>
                      <span className="text-xs">{k.mine ? "คุณเลือกอยู่" : LIGHT[k.light].label}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            <HourPicker hours={hours} price={locker?.price ?? null} onChange={setHours} />
            {/* บอกให้รู้ว่ายังขาดอะไร กดถัดไปตอนยังไม่ครบแล้วจะสั่น */}
            {(!locker || hours === null) && (
              <p key={nudge} role={nudge ? "alert" : "status"} className={`mb-3 rounded-xl bg-amber-100 px-3 py-2 text-sm font-bold text-amber-900 ${nudge ? "shake" : ""}`}>
                กรุณาเลือก{!locker ? "ช่องตู้" : ""}
                {!locker && hours === null ? " และ" : ""}
                {hours === null ? "ระยะเวลาฝาก" : ""}ก่อน
              </p>
            )}
            <button className="btn" aria-disabled={!locker || hours === null} onClick={() => (locker && hours !== null ? setStep(1) : setNudge((n) => n + 1))}>
              ถัดไป
            </button>
          </>
        )}

        {(step === 1 || step === 2) && (
          <>
            <p className="text-sm text-muted">
              {locker?.name} · ฝาก {hours} ชั่วโมง · ค่าบริการ {(locker?.price ?? 0) * (hours ?? 0)} บาท
            </p>
            {!!locker?.price && <p className="text-sm text-amber-800">ยังไม่เปิดรับชำระผ่าน QR พร้อมเพย์ จึงไม่มีการเรียกเก็บเงินจริง</p>}
            <p className="mb-3 font-bold">{step === 1 ? "ตั้ง PIN 4–6 หลัก" : "กรอก PIN อีกครั้ง"}</p>
            <PinPad value={step === 1 ? first : pin} onChange={step === 1 ? setFirst : setPin} />
            <div className="mt-4 flex justify-center gap-3">
              <button
                className="btn-soft"
                onClick={() => {
                  setPin("");
                  setStep(step - 1);
                }}
              >
                ย้อนกลับ
              </button>
              {step === 1 ? (
                <button
                  className="btn"
                  disabled={first.length < 4}
                  onClick={() => {
                    setError("");
                    setStep(2);
                  }}
                >
                  ถัดไป
                </button>
              ) : (
                <button className="btn" disabled={pin.length < 4 || busy} onClick={confirm}>
                  ยืนยันการจอง
                </button>
              )}
            </div>
          </>
        )}

      </div>
    </>
  );
}

export default function Deposit() {
  return (
    <div className="mx-auto max-w-lg">
      <PageTitle icon="box" title="ฝากของ" sub="จองบนเว็บ แล้วไปกด PIN ที่ตู้ภายใน 10 นาที" />
      <RequireUser face>{() => <Flow />}</RequireUser>
    </div>
  );
}
