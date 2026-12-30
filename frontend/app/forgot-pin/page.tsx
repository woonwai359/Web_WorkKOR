"use client";

import { PageTitle, RequireUser } from "../_components/ui";
import VerifyFlow from "../_components/VerifyFlow";

export default function ForgotPin() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="keypad" title="ลืม PIN" sub="สแกนใบหน้า แล้วตั้ง PIN ใหม่ได้เลย" />
      <RequireUser face>{() => <VerifyFlow path="/booking/pin" pinLabel="ตั้ง PIN ใหม่" doneTitle="ตั้ง PIN ใหม่แล้ว" doneText="ใช้ PIN ใหม่นี้ตอนรับของ" />}</RequireUser>
    </div>
  );
}
