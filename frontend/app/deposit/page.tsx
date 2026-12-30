"use client";

import Link from "next/link";
import { useState } from "react";
import Success from "../_components/Success";
import HourPicker from "../_components/HourPicker";
import { api, formatTime, useApi, type MyData } from "../_components/api";
import { Notice, PageTitle, LIGHT, PinPad, RequireUser, Steps, type Location } from "../_components/ui";

function Flow() {
  const { data: mine } = useApi<MyData>("/booking");
  const { data: places, error: loadError } = useApi<{ data: Location[] }>("/locations", 5000);
  const [step, setStep] = useState(0);
  const [locker, setLocker] = useState<{ id: number; name: string; price: number } | null>(null);
  const [pin, setPin] = useState("");
  const [hours, setHours] = useState<number | null>(null);
  const [nudge, setNudge] = useState(0);
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (step < 3 && mine?.booking) {
    return (
      <div className="card text-center">
        <p className="mb-4">คุณมีของฝากอยู่ที่ช่อง {mine.booking.locker} (จองได้คนละ 1 ช่อง)</p>
        <Link href="/my" className="btn">
          ไปที่ตู้ของฉัน
        </Link>
      </div>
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
      setError("");
      setStep(3);
    } catch (e) {
      setError((e as Error).message);
      setPin("");
      setFirst("");
      setStep(0);
      setLocker(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Steps names={["เลือกช่อง", "ตั้ง PIN", "ยืนยัน PIN", "ใส่ของ"]} current={step} />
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
                      disabled={k.light !== "green"}
                      aria-pressed={locker?.id === k.id}
                      onClick={() => setLocker({ id: k.id, name: `${l.name} · ${k.number}`, price: l.price_per_hour })}
                      className={`min-h-14 cursor-pointer rounded-lg border py-1 disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:ring-3 aria-pressed:ring-brand ${LIGHT[k.light].box}`}
                    >
                      <b className="block">{k.number}</b>
                      <span className="text-xs">{LIGHT[k.light].label}</span>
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
                  ยืนยันฝากของ
                </button>
              )}
            </div>
          </>
        )}

        {step === 3 && (
          <Success
            processing="กำลังเปิดตู้…"
            title="ฝากของสำเร็จ"
            door="in"
            text="ส่งคำสั่งเปิดช่องแล้ว ใส่ของแล้วปิดประตูให้สนิท"
            rows={[
              ["ช่อง", locker?.name ?? "-"],
              ["ระยะเวลา", `${hours} ชั่วโมง`],
              ["ค่าบริการ", `${(locker?.price ?? 0) * (hours ?? 0)} บาท`],
              ["ฝากได้ถึง", formatTime(new Date(Date.now() + (hours ?? 0) * 3600 * 1000).toISOString())],
            ]}
          >
            <Link href="/my" className="btn">
              ดูตู้ของฉัน
            </Link>
          </Success>
        )}
      </div>
    </>
  );
}

export default function Deposit() {
  return (
    <div className="mx-auto max-w-lg">
      <PageTitle icon="box" title="ฝากของ" sub="ฝากได้สูงสุด 24 ชั่วโมง คนละ 1 ช่อง" />
      <RequireUser face>{() => <Flow />}</RequireUser>
    </div>
  );
}
