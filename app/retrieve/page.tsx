"use client";

import Link from "next/link";
import { PageTitle, RequireUser } from "../_components/ui";
import VerifyFlow from "../_components/VerifyFlow";

export default function Retrieve() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="open" title="รับของ" sub="ยืนยันด้วย PIN และใบหน้า แล้วตู้จะเปิดเอง" />
      <RequireUser face>
        {() => (
          <>
            <VerifyFlow path="/booking/retrieve" pinLabel="กรอก PIN" doneTitle="ยืนยันสำเร็จ" doneText="ส่งคำสั่งเปิดช่องแล้ว อย่าลืมหยิบของและปิดประตู" />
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
