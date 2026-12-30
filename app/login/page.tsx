"use client";

import { useEffect, useState } from "react";
import InAppNotice from "../_components/InAppNotice";
import { api, DEMO } from "../_components/api";
import { Icon, type IconName } from "../_components/icons";
import ForgotPassword from "../_components/ForgotPassword";
import Mascot from "../_components/Mascot";
import PasswordInput from "../_components/PasswordInput";
import { Sparkle } from "../_components/Scene";
import { Notice } from "../_components/ui";
import { DemoLogin } from "../_demo/Demo";

const RULES: [IconName, string, string, string][] = [
  ["box", "คนละ 1 ช่อง", "จองได้ครั้งละหนึ่งช่องเท่านั้น", "bg-sky-100 text-sky-700"],
  ["clock", "ฝากได้ 24 ชั่วโมง", "เกินเวลา ผู้ดูแลเปิดเคลียร์ได้", "bg-amber-100 text-amber-700"],
  ["face", "PIN และใบหน้า", "ยืนยันสองชั้นบนเว็บตอนรับของ", "bg-violet-100 text-violet-700"],
  ["lock", "ผิด 5 ครั้ง ยืนยันทางอีเมล", "รหัสอีเมลผิดอีก 5 ครั้ง ผู้ดูแลต้องเปิดให้", "bg-rose-100 text-rose-700"],
  ["check", "ค่าบริการ 0 บาท", "ใช้ฟรีในช่วงนี้", "bg-emerald-100 text-emerald-700"],
  ["shield", "ดูแลข้อมูลตาม PDPA", DEMO ? "ใบหน้าเก็บเป็นตัวเลขในเครื่องนี้ ไม่ส่งออกไปไหน" : "ใบหน้าเก็บเป็นตัวเลขเข้ารหัส ไม่เก็บรูป ลบเองได้", "bg-blue-100 text-blue-700"],
  ["pin", "ตรวจสอบย้อนหลังได้", "ทุกการเปิดตู้ถูกบันทึกไว้", "bg-teal-100 text-teal-700"],
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M47 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.3 38 47 31.8 47 24.5z" />
      <path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 010-9.2l-7.9-6.2a24 24 0 000 21.6z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

type Mode = "login" | "register" | "forgot";

const NOTES: Record<string, string> = {
  not_configured: "ระบบยังไม่ได้เปิดล็อกอินด้วย Google",
  failed: "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง",
  server: "Google ยืนยันแล้ว แต่ระบบบันทึกบัญชีไม่ได้ กรุณาลองใหม่ หรือแจ้งผู้ดูแล",
  need_consent: "ยังไม่มีบัญชีนี้ กรุณาเลือกสมัครสมาชิกและยอมรับเงื่อนไขก่อน",
};

export default function Login() {
  const [mode, setMode] = useState<Mode>("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", password_confirmation: "" });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const [nudge, setNudge] = useState(0);
  const [off, setOff] = useState({ google: false, mail: false });

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("verified")) setDone("ยืนยันอีเมลแล้ว เข้าสู่ระบบได้เลย");
    const code = query.get("login_error");
    if (code && NOTES[code]) {
      setError(NOTES[code]);
      if (code === "need_consent") setMode("register");
    }
    // บริการไหนยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์ ให้บอกก่อนกด
    if (!DEMO)
      api<{ google: { ok: boolean }; mail: { ok: boolean } }>("/health")
        .then((h) => setOff({ google: !h.google.ok, mail: !h.mail.ok }))
        .catch(() => {});
  }, []);

  const signup = mode === "register";
  const googleReady = !signup || agree;

  function change(next: Mode) {
    setMode(next);
    setError("");
    setDone("");
  }

  // กดสมัครทั้งที่ยังไม่ติ๊ก: พาไปที่ช่องยอมรับ และสั่นให้เห็น
  function remind() {
    setNudge((n) => n + 1);
    const box = document.getElementById("agree");
    box?.scrollIntoView({ behavior: "smooth", block: "center" });
    box?.focus({ preventScroll: true });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (signup && !agree) return remind();
    setBusy(true);
    setError("");
    setDone("");
    try {
      await api(signup ? "/register" : "/login", "POST", signup ? { ...form, consent: agree } : form);
      window.location.href = "/me";
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof form, label: string, type: string, autoComplete: string) => (
    <label className="block text-sm font-bold">
      {label}
      {type === "password" ? (
        <PasswordInput autoComplete={autoComplete} required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      ) : (
        <input className="field mt-1 font-normal" type={type} autoComplete={autoComplete} required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      )}
    </label>
  );

  return (
    <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-line bg-white shadow-lg md:grid md:grid-cols-[5fr_7fr]">
      {/* ฝั่งน้องตู้ */}
      <div className="hero relative flex flex-col items-center justify-center px-5 py-7 text-center">
        <Sparkle className="top-5 left-6 h-5 w-5 text-amber-300" />
        <Sparkle className="top-14 right-7 h-4 w-4 text-pink-300 [animation-delay:-1s]" />
        <Sparkle className="bottom-10 left-10 h-3 w-3 text-sky-400 [animation-delay:-2s]" />
        <p key={mode + String(agree)} role="status" className="pop mb-3 rounded-2xl bg-white px-4 py-2 text-sm font-bold shadow-md">
          {mode === "forgot" ? "ไม่เป็นไรครับ ตั้งรหัสใหม่ได้" : signup ? (agree ? "พร้อมแล้ว สมัครได้เลยครับ" : "อ่านเงื่อนไขก่อนนะครับ") : "ยินดีต้อนรับกลับมาครับ"}
        </p>
        <Mascot mood={signup && agree ? "cheer" : mode === "forgot" ? "think" : "happy"} className="w-32 md:w-52" />
        <h1 className="mt-3 text-2xl leading-tight font-bold">
          เข้าสู่ระบบ / <span className="marker text-brand">สมัครสมาชิก</span>
        </h1>
        <p className="mt-1 text-sm text-muted">{DEMO ? "กดปุ่มบัญชีทดลองเพื่อเข้าได้ทันที" : "ใช้บัญชี Google หรืออีเมลของคุณก็ได้"}</p>
      </div>

      <div className="p-5 md:p-6">
        {mode !== "forgot" && (
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-tint p-1">
            {(
              [
                ["login", "เข้าสู่ระบบ"],
                ["register", "สมัครสมาชิก"],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={mode === key} onClick={() => change(key)} className="cursor-pointer rounded-lg py-2 text-sm font-bold text-muted transition aria-pressed:bg-white aria-pressed:text-brand aria-pressed:shadow-sm">
                {label}
              </button>
            ))}
          </div>
        )}
        {mode === "forgot" && <h2 className="heading mb-3 text-lg font-bold">ลืมรหัสผ่าน</h2>}

        {mode === "forgot" ? (
          <ForgotPassword initialEmail={form.email} onBack={() => change("login")} />
        ) : (
          <>
            <Notice text={error} />
            <Notice text={done} tone="success" />
            {!DEMO && <InAppNotice />}
            {off.google && <Notice text="ระบบยังไม่ได้เปิดล็อกอินด้วย Google" />}
            {signup && off.mail && <Notice text="ระบบส่งอีเมลยังไม่เปิด ตอนนี้สมัครด้วยอีเมลไม่ได้ ให้ใช้ Google" />}

                {DEMO && <DemoLogin />}
                {/* ลิงก์ธรรมดา เพราะต้องออกไปหน้า Google */}
                {!DEMO && <a href={googleReady ? `/api/auth/google/redirect${signup ? "?consent=1" : ""}` : undefined} aria-disabled={!googleReady} onClick={googleReady ? undefined : remind} role="link" tabIndex={0} onKeyDown={(e) => !googleReady && e.key === "Enter" && remind()} className="btn-soft w-full !border-2 shadow-sm">
                  <GoogleIcon />
                  {signup ? "สมัครด้วย Google" : "เข้าสู่ระบบด้วย Google"}
                </a>}
                {!DEMO && !googleReady && <p className="mt-2 text-center text-sm font-bold text-amber-800">สมัครด้วย Google ก็ต้องติ๊กยอมรับเงื่อนไขก่อนนะครับ</p>}
                <div className="my-3 flex items-center gap-3 text-xs text-muted">
                  <span className="h-px flex-1 bg-line" />
                  หรือใช้อีเมล
                  <span className="h-px flex-1 bg-line" />
                </div>
            <form key={mode} onSubmit={submit} className="rise space-y-3">
              {signup && field("name", "ชื่อที่แสดง", "text", "name")}
              {field("email", "อีเมล", "email", "email")}
              {field("password", signup ? "ตั้งรหัสผ่าน (8 ตัวขึ้นไป มีตัวอักษรและตัวเลข)" : "รหัสผ่าน", "password", signup ? "new-password" : "current-password")}
              {signup && field("password_confirmation", "ยืนยันรหัสผ่าน", "password", "new-password")}

              {signup && (
                <>
                  <details className="rounded-xl border border-line p-3">
                    <summary className="cursor-pointer text-sm font-bold">เงื่อนไขการใช้งาน (กดอ่าน)</summary>
                    <ul className="mt-2 space-y-2">
                      {RULES.map(([icon, title, text, color]) => (
                        <li key={title} className="flex items-center gap-3">
                          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${color}`}>
                            <Icon name={icon} className="h-5 w-5" />
                          </span>
                          <span>
                            <b className="block text-sm leading-tight">{title}</b>
                            <span className="block text-xs text-muted">{text}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                  {!agree && (
                    <p key={nudge} role={nudge ? "alert" : undefined} className={`rounded-lg bg-amber-100 px-3 py-2 text-center text-sm font-bold text-amber-900 ${nudge ? "shake" : ""}`}>
                      กรุณาติ๊กยอมรับเงื่อนไขด้านล่างก่อน จึงจะสมัครได้
                    </p>
                  )}
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-sm transition ${agree ? "border-emerald-400 bg-emerald-50" : "border-dashed border-brand/40 bg-tint"}`}>
                    <input id="agree" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    ข้าพเจ้าอ่านและยอมรับเงื่อนไขการใช้งาน และยินยอมให้เก็บข้อมูลตาม PDPA
                  </label>
                </>
              )}

              <button className="btn w-full" disabled={busy} aria-disabled={signup && !agree}>
                {signup ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}
              </button>
            </form>

            {mode === "login" && (
              <button type="button" onClick={() => change("forgot")} className="mt-2 cursor-pointer text-sm font-bold text-brand underline">
                ลืมรหัสผ่าน
              </button>
            )}
                        </>
        )}
      </div>
    </div>
  );
}
