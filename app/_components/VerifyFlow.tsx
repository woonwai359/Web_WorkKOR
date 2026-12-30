"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Success from "./Success";
import { api, formatTime, useApi, type MyData } from "./api";
import EmailVerify from "./EmailVerify";
import FaceScan from "./FaceScan";
import { Notice, PinPad, Steps } from "./ui";

/** กรอก PIN แล้วสแกนหน้า ใช้ทั้งหน้ารับของ และหน้าตั้ง PIN ใหม่ */
export default function VerifyFlow({ path, pinLabel, doneTitle, doneText }: { path: string; pinLabel: string; doneTitle: string; doneText: string }) {
  const { data, reload } = useApi<MyData>("/booking");
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [scanFailed, setScanFailed] = useState(false);
  const [email, setEmail] = useState(false);
  const retrieving = path === "/booking/retrieve";

  async function next() {
    setError("");
    // ตั้ง PIN ใหม่ไม่ต้องตรวจ PIN เดิม
    if (retrieving) {
      setChecking(true);
      try {
        await api("/booking/pin/check", "POST", { pin });
      } catch (e) {
        setError((e as Error).message);
        setPin("");
        reload().catch(() => {});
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

  if (step < 2 && data.booking?.admin_only && !email) {
    return (
      <div role="alert" className="card text-center">
        <p className="font-bold text-rose-700">ช่อง {data.booking.locker} ถูกล็อกแล้ว</p>
        <p className="mt-1">ต้องให้ผู้ดูแลกดเปิดให้เท่านั้น</p>
      </div>
    );
  }

  const popup = email && (
    <EmailVerify
      pin={pin}
      onClose={() => setEmail(false)}
      onDone={() => router.push("/my")}
      onLocked={async () => {
        const latest = await api<MyData>("/booking").catch(() => null);
        reload().catch(() => {});
        return !!latest?.booking?.admin_only;
      }}
    />
  );

  // ผิดครบ 5 ครั้ง: PIN และใบหน้าใช้ไม่ได้แล้ว เหลือทางอีเมล
  if (step < 2 && data.booking?.need_email) {
    return (
      <div className="card text-center">
        <p className="font-bold">ยืนยันผิดครบ 5 ครั้งแล้ว</p>
        <p className="mt-1 mb-4 text-sm text-muted">เพื่อความปลอดภัยของช่อง {data.booking.locker} ต้องยืนยันด้วยรหัสทางอีเมล</p>
        {retrieving ? (
          <button type="button" className="btn" onClick={() => setEmail(true)}>
            ยืนยันทางอีเมล
          </button>
        ) : (
          <Link href="/retrieve" className="btn">
            ไปที่หน้ารับของ
          </Link>
        )}
        {popup}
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
              onFail={() => {
                setScanFailed(true);
                reload().catch(() => {});
              }}
            />
            {retrieving && scanFailed && (
              <button type="button" className="btn mt-3 w-full" onClick={() => setEmail(true)}>
                ยืนยันทางอีเมลแทน
              </button>
            )}
            {popup}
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
            door={retrieving ? "out" : undefined}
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
