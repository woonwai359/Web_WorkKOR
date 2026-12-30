"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useApi, type MyData } from "../_components/api";
import EmailVerify from "../_components/EmailVerify";
import FaceScan from "../_components/FaceScan";
import MobileOnly from "../_components/MobileOnly";
import StageCard, { useCountdown } from "../_components/stage";
import Success from "../_components/Success";
import { Led, PageTitle, RequireUser } from "../_components/ui";

/** รับของ: กด PIN ที่ตู้ → สแกนหน้าบนมือถือ → กดเปิดที่ตู้ → หยิบของแล้วปิดตู้ */
function Flow() {
  const { data, reload } = useApi<MyData>("/booking", 5000);
  const [failed, setFailed] = useState(false);
  const [email, setEmail] = useState(false);
  const [leaving, setLeaving] = useState("");
  const booking = data?.booking;
  const { text } = useCountdown(booking?.stage === "requested" ? booking.stage_until : null);

  // จำไว้ว่ากำลังหยิบของ พอปิดตู้แล้วการจองหายไป = สำเร็จ
  useEffect(() => {
    if (booking?.stage === "leaving") setLeaving(booking.locker);
    else if (booking) setLeaving("");
  }, [booking]);

  if (!data) return <p className="card text-center text-muted">กำลังโหลด…</p>;
  if (!booking) {
    return (
      <div className="card text-center">
        {leaving ? (
          <Success processing="กำลังปิดตู้…" title="รับของเรียบร้อย" door="out" text="ปิดตู้แล้ว ขอบคุณที่ใช้บริการ" rows={[["ตู้", leaving]]}>
            <Link href="/my" className="btn">
              ตู้ของฉัน
            </Link>
          </Success>
        ) : (
          <>
            <p className="mb-4">คุณยังไม่มีของฝากอยู่</p>
            <Link href="/deposit" className="btn">
              ฝากของ
            </Link>
          </>
        )}
      </div>
    );
  }
  if (booking.admin_only) {
    return (
      <div role="alert" className="card text-center">
        <p className="font-bold text-rose-700">ตู้ {booking.locker} ถูกล็อกแล้ว</p>
        <p className="mt-1">ต้องให้ผู้ดูแลกดเปิดให้เท่านั้น</p>
      </div>
    );
  }

  const popup = email && (
    <EmailVerify
      onClose={() => setEmail(false)}
      onLocked={async () => {
        const latest = await api<MyData>("/booking").catch(() => null);
        reload().catch(() => {});
        return !!latest?.booking?.admin_only;
      }}
      onDone={() => {
        setEmail(false);
        reload().catch(() => {});
      }}
    />
  );

  if (booking.need_email) {
    return (
      <div className="card text-center">
        <p className="font-bold">กด PIN หรือสแกนหน้าผิดครบ 5 ครั้งแล้ว</p>
        <p className="mt-1 mb-4 text-sm text-muted">เพื่อความปลอดภัยของตู้ {booking.locker} ต้องยืนยันด้วยรหัสทางอีเมล</p>
        <button type="button" className="btn" onClick={() => setEmail(true)}>
          ยืนยันทางอีเมล
        </button>
        {popup}
      </div>
    );
  }
  if (booking.stage !== "requested") {
    return (
      <>
        <StageCard booking={booking} />
        {popup}
      </>
    );
  }

  return (
    <div className="card text-center">
      <p className="flex items-center justify-center gap-2 text-lg font-bold">
        <Led light="blue" className="h-3 w-3" />
        ตู้ {booking.locker} รอสแกนใบหน้า
      </p>
      <p className="mb-3 text-sm text-muted">
        เหลือเวลา <b className="tabular-nums">{text}</b> ถ้าคุณไม่ได้กด PIN ที่ตู้ ไม่ต้องสแกน แล้วแจ้งผู้ดูแล
      </p>
      <MobileOnly>
        <FaceScan
          action="เริ่มสแกน"
          onDone={async (descriptor) => {
            await api("/booking/face", "POST", { descriptor });
            await reload().catch(() => {});
          }}
          onFail={() => {
            setFailed(true);
            reload().catch(() => {});
          }}
        />
        {failed && (
          <button type="button" className="btn mt-3 w-full" onClick={() => setEmail(true)}>
            ยืนยันทางอีเมลแทน
          </button>
        )}
      </MobileOnly>
      {popup}
    </div>
  );
}

export default function Retrieve() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="open" title="รับของ" sub="กด PIN ที่ตู้ แล้วสแกนใบหน้าบนมือถือ" />
      <RequireUser face>
        {() => (
          <>
            <Flow />
            <p className="mt-3 text-center">
              <Link href="/forgot-pin" className="text-sm font-bold text-brand underline">
                ลืม PIN
              </Link>
              {" · "}
              <Link href="/pickup" className="text-sm font-bold text-brand underline">
                รับของแทนเจ้าของ
              </Link>
            </p>
          </>
        )}
      </RequireUser>
    </div>
  );
}
