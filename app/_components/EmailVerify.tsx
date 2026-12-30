"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import OtpInput from "./OtpInput";
import Success from "./Success";
import { Notice } from "./ui";

/** popup ยืนยันด้วยรหัสทางอีเมล: กรอกถูกตู้เปิด ผิดครบ 5 ครั้งต้องให้ผู้ดูแลเปิด */
export default function EmailVerify({ pin, onClose, onDone, onLocked }: { pin: string; onClose: () => void; onDone: () => void; onLocked: () => Promise<boolean> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState<"code" | "done" | "locked">("code");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locker, setLocker] = useState("");

  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setCode("");
      setError((e as Error).message);
      if (await onLocked()) setStage("locked");
    } finally {
      setBusy(false);
    }
  }

  const send = () =>
    attempt(async () => {
      setMessage("");
      setMessage((await api<{ message: string }>("/booking/code", "POST", { pin })).message);
    });

  // เปิด popup แล้วส่งรหัสให้เลย
  useEffect(() => {
    dialog.current?.showModal();
    send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = stage === "done" ? onDone : onClose;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="email-verify"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="pop m-auto w-[min(92vw,26rem)] rounded-3xl border border-line bg-white p-5 text-center text-ink shadow-lg backdrop:bg-black/50"
    >
      {stage === "code" && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            attempt(async () => {
              setLocker((await api<{ locker: string }>("/booking/retrieve/code", "POST", { code })).locker);
              setStage("done");
            });
          }}
        >
          <h2 id="email-verify" className="text-xl font-bold">
            ยืนยันทางอีเมล
          </h2>
          {!message && !error && <p role="status" className="text-sm text-muted">กำลังส่งรหัส…</p>}
          <Notice text={message} tone="success" />
          <Notice text={error} />
          <p className="text-sm text-muted">กรอกรหัส 6 หลักจากอีเมล ใช้ได้ 15 นาที ถ้าไม่เจอให้ดูในอีเมลขยะ</p>
          <OtpInput value={code} onChange={setCode} />
          <button className="btn w-full" disabled={busy || code.length < 6}>
            ยืนยันและเปิดตู้
          </button>
          <button type="button" className="btn-soft w-full" disabled={busy} onClick={send}>
            ส่งรหัสอีกครั้ง
          </button>
          <button type="button" className="btn-soft w-full" onClick={close}>
            ปิด
          </button>
        </form>
      )}

      {stage === "done" && (
        <Success processing="กำลังตรวจสอบ…" title="ตู้เปิดแล้ว" door="out" text="ส่งคำสั่งเปิดช่องแล้ว อย่าลืมหยิบของและปิดประตู" rows={[["ช่อง", locker]]}>
          <button type="button" className="btn" onClick={close}>
            ตกลง
          </button>
        </Success>
      )}

      {stage === "locked" && (
        <div role="alert">
          <p aria-hidden className="text-5xl">🔒</p>
          <h2 id="email-verify" className="mt-2 text-xl font-bold text-rose-700">
            ช่องนี้ถูกล็อกแล้ว
          </h2>
          <p className="my-3">กรอกรหัสผิดครบ 5 ครั้ง ต้องให้ผู้ดูแลกดเปิดให้เท่านั้น ระบบแจ้งผู้ดูแลแล้ว</p>
          <button type="button" className="btn" onClick={close}>
            ตกลง
          </button>
        </div>
      )}
    </dialog>
  );
}
