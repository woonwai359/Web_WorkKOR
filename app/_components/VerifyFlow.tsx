"use client";

import Link from "next/link";
import { useState } from "react";
import Success from "./Success";
import { api, formatTime, useApi, type MyData } from "./api";
import FaceScan from "./FaceScan";
import { Notice, PinPad, Steps } from "./ui";

/** กรอก PIN แล้วสแกนหน้า ใช้ทั้งหน้ารับของ และหน้าตั้ง PIN ใหม่ */
export default function VerifyFlow({ path, pinLabel, doneTitle, doneText }: { path: string; pinLabel: string; doneTitle: string; doneText: string }) {
  const { data } = useApi<MyData>("/booking");
  const [step, setStep] = useState(0);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  async function next() {
    setError("");
    // ตั้ง PIN ใหม่ไม่ต้องตรวจ PIN เดิม
    if (path === "/booking/retrieve") {
      setChecking(true);
      try {
        await api("/booking/pin/check", "POST", { pin });
      } catch (e) {
        setError((e as Error).message);
        setPin("");
        return;
      } finally {
        setChecking(false);
      }
    }
    setStep(1);
    api("/booking/verifying", "POST").catch(() => {});
  }

  if (!data) return <p className="card text-center text-muted">กำลังโหลด…</p>;
  if (step < 2 && !data.booking) {
    return (
      <div className="card text-center">
        <p className="mb-4">คุณยังไม่มีของฝากอยู่</p>
        <Link href="/deposit" className="btn">
          ฝากของ
        </Link>
      </div>
    );
  }

  return (
    <>
      <Steps names={[pinLabel, "สแกนใบหน้า", "เสร็จสิ้น"]} current={step} />
      <div className="card text-center">
        {step === 0 && (
          <>
            <p className="mb-3 font-bold">
              ช่อง {data.booking?.locker} · {pinLabel}
            </p>
            <Notice text={error} />
            <PinPad
              value={pin}
              onChange={(v) => {
                setError("");
                setPin(v);
              }}
            />
            <button className="btn mt-4" disabled={pin.length < 4 || checking} onClick={next}>
              {checking ? "กำลังตรวจ PIN…" : "ถัดไป"}
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <FaceScan
              action="เริ่มสแกน"
              onDone={async (descriptor) => {
                // ตรวจ PIN และใบหน้าที่เซิร์ฟเวอร์
                await api(path, "POST", { pin, descriptor });
                setStep(2);
              }}
            />
            <button
              className="btn-soft mt-3"
              onClick={() => {
                setPin("");
                setStep(0);
              }}
            >
              กรอก PIN ใหม่
            </button>
          </>
        )}

        {step === 2 && (
          <Success
            processing="กำลังตรวจสอบ…"
            title={doneTitle}
            door={path === "/booking/retrieve" ? "out" : undefined}
            text={doneText}
            rows={[
              ["ช่อง", data.booking?.locker ?? "-"],
              ["เวลา", formatTime(new Date().toISOString())],
            ]}
          >
            <Link href="/my" className="btn">
              ตู้ของฉัน
            </Link>
          </Success>
        )}
      </div>
    </>
  );
}
