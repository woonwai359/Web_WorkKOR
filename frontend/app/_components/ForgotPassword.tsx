"use client";

import { useState } from "react";
import { api } from "./api";
import OtpInput from "./OtpInput";
import PasswordInput from "./PasswordInput";
import Success from "./Success";
import { Notice } from "./ui";

/** ลืมรหัสผ่าน: กรอกอีเมล → รับ OTP ทางอีเมล → กรอก OTP และรหัสใหม่ */
export default function ForgotPassword({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const send = () =>
    run(async () => {
      setMessage((await api<{ message: string }>("/password/forgot", "POST", { email })).message);
      setStep("code");
    });

  if (step === "done") {
    return (
      <Success processing="กำลังบันทึก…" title="ตั้งรหัสผ่านใหม่แล้ว">
        <button type="button" className="btn" onClick={onBack}>
          เข้าสู่ระบบ
        </button>
      </Success>
    );
  }

  return (
    <div className="rise space-y-3">
      <Notice text={error} />
      {step === "email" ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className="block text-sm font-bold">
            อีเมลที่ใช้สมัคร
            <input className="field mt-1 font-normal" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn w-full" disabled={busy}>
            ส่งรหัส OTP
          </button>
        </form>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("/password/reset", "POST", { email, code, password, password_confirmation: again });
              setStep("done");
            });
          }}
        >
          <Notice text={message} tone="success" />
          <p className="text-center text-sm text-muted">กรอกรหัส 6 หลักจากอีเมล ใช้ได้ 10 นาที</p>
          <OtpInput value={code} onChange={setCode} />
          <PasswordInput aria-label="รหัสผ่านใหม่" placeholder="รหัสผ่านใหม่ (8 ตัวขึ้นไป มีตัวอักษรและตัวเลข)" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordInput aria-label="ยืนยันรหัสผ่านใหม่" placeholder="ยืนยันรหัสผ่านใหม่" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
          <button className="btn w-full" disabled={busy || code.length < 6}>
            ตั้งรหัสผ่านใหม่
          </button>
          <button type="button" className="btn-soft w-full" disabled={busy} onClick={send}>
            ส่งรหัสอีกครั้ง
          </button>
        </form>
      )}
      <button type="button" onClick={onBack} className="btn-soft w-full">
        กลับไปเข้าสู่ระบบ
      </button>
    </div>
  );
}
