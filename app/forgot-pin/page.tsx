"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useApi, type MyData } from "../_components/api";
import FaceScan from "../_components/FaceScan";
import MobileOnly from "../_components/MobileOnly";
import Success from "../_components/Success";
import { PageTitle, PinPad, RequireUser, Steps } from "../_components/ui";

/** ตั้ง PIN ใหม่ แล้วยืนยันด้วยใบหน้า */
function Flow() {
  const { data, reload } = useApi<MyData>("/booking");
  const [step, setStep] = useState(0);
  const [pin, setPin] = useState("");

  // ระหว่างสแกนหน้า ตู้เป็นสีน้ำเงิน ต่อเวลาเรื่อยๆ จนกว่าจะออกจากหน้านี้
  useEffect(() => {
    if (step !== 1) return;
    const mark = () => api("/booking/verifying", "POST").catch(() => {});
    mark();
    const timer = setInterval(mark, 20_000);
    return () => clearInterval(timer);
  }, [step]);

  if (!data) return <p className="card text-center text-muted">กำลังโหลด…</p>;
  const booking = data.booking;
  if (step < 2 && (!booking || booking.need_email || booking.admin_only)) {
    return (
      <div className="card text-center">
        <p className="mb-4">{!booking ? "คุณยังไม่มีของฝากอยู่" : booking.admin_only ? "ตู้ถูกล็อก ต้องให้ผู้ดูแลเปิดให้เท่านั้น" : "ยืนยันผิดครบ 5 ครั้งแล้ว ต้องยืนยันด้วยรหัสทางอีเมลก่อน"}</p>
        {!booking?.admin_only && (
          <Link href={booking ? "/retrieve" : "/deposit"} className="btn">
            {booking ? "ไปที่หน้ารับของ" : "ฝากของ"}
          </Link>
        )}
      </div>
    );
  }

  return (
    <>
      <Steps names={["ตั้ง PIN ใหม่", "สแกนใบหน้า", "เสร็จสิ้น"]} current={step} />
      <div className="card text-center">
        {step === 0 && (
          <>
            <p className="mb-3 font-bold">ตู้ {booking?.locker} · ตั้ง PIN ใหม่ 4–6 หลัก</p>
            <PinPad value={pin} onChange={setPin} />
            <button className="btn mt-4" disabled={pin.length < 4} onClick={() => setStep(1)}>
              ถัดไป
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <FaceScan
              action="เริ่มสแกน"
              onDone={async (descriptor) => {
                await api("/booking/pin", "POST", { pin, descriptor });
                setStep(2);
              }}
              onFail={() => reload().catch(() => {})}
            />
            <button className="btn-soft mt-3" onClick={() => setStep(0)}>
              กรอก PIN ใหม่
            </button>
          </>
        )}
        {step === 2 && (
          <Success processing="กำลังบันทึก…" title="ตั้ง PIN ใหม่แล้ว" text="ใช้ PIN ใหม่นี้กดที่ตู้">
            <Link href="/my" className="btn">
              ตู้ของฉัน
            </Link>
          </Success>
        )}
      </div>
    </>
  );
}

export default function ForgotPin() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="keypad" title="ลืม PIN" sub="สแกนใบหน้า แล้วตั้ง PIN ใหม่ได้เลย" />
      <RequireUser face>
        {() => (
          <MobileOnly>
            <Flow />
          </MobileOnly>
        )}
      </RequireUser>
    </div>
  );
}
