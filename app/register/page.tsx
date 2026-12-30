"use client";

import Link from "next/link";
import { useState } from "react";
import Success from "../_components/Success";
import { api } from "../_components/api";
import FaceScan from "../_components/FaceScan";
import MobileOnly from "../_components/MobileOnly";
import { PageTitle, RequireUser } from "../_components/ui";

function Flow({ registered }: { registered: boolean }) {
  const [agree, setAgree] = useState(false);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="card">
        <Success processing="กำลังบันทึกใบหน้า…" title="ลงทะเบียนใบหน้าสำเร็จ" text="ใช้ได้กับตู้ทุกจุด">
          <Link href="/deposit" className="btn">
            ฝากของ
          </Link>
        </Success>
      </div>
    );
  }

  return (
    <div className="card text-center">
      {started ? (
        <FaceScan
          action="สแกนและบันทึก"
          angles
          onDone={async (descriptor) => {
            await api("/face", "POST", { consent: true, descriptor });
            setDone(true);
          }}
        />
      ) : (
        <>
          {registered && <p className="mb-3 rounded-lg bg-tint py-2 text-sm">คุณลงทะเบียนใบหน้าแล้ว สแกนใหม่เพื่อแทนของเดิมได้</p>}
          <ul className="mb-4 list-disc rounded-lg border border-line py-3 pr-3 pl-8 text-left text-sm">
            <li>เก็บใบหน้าเป็นตัวเลขแบบเข้ารหัส ไม่เก็บรูป</li>
            <li>ลบข้อมูลใบหน้าเองได้ที่หน้าตู้ของฉัน</li>
            <li>สแกนหน้าตรง หันซ้าย หันขวา และกะพริบตา เพื่อยืนยันว่าเป็นคนจริง</li>
          </ul>
          <label className="mb-4 flex cursor-pointer items-center justify-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            ยินยอมให้เก็บข้อมูลใบหน้าตาม PDPA
          </label>
          <button className="btn" disabled={!agree} onClick={() => setStarted(true)}>
            เปิดกล้อง
          </button>
        </>
      )}
    </div>
  );
}

export default function Register() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="face" title="ลงทะเบียนใบหน้า" sub="ลงทะเบียนครั้งเดียว ใช้ได้ทุกตู้" />
      <RequireUser>
        {(user) => (
          <MobileOnly>
            <Flow registered={user.has_face} />
          </MobileOnly>
        )}
      </RequireUser>
    </div>
  );
}
