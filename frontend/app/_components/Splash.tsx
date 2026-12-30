"use client";

import { useEffect, useRef, useState } from "react";
import { Lock } from "./Logo";

export const SPLASH_KEY = "splash-seen";

const TOP = "M0 30Q55 -5 110 30T220 30T330 30T440 30V60H0Z";
const BOTTOM = "M0 30Q55 65 110 30T220 30T330 30T440 30V0H0Z";

function Edge({ d, className }: { d: string; className: string }) {
  return (
    <svg viewBox="0 0 440 60" preserveAspectRatio="none" aria-hidden className={`block h-[60px] w-full ${className}`}>
      <path d={d} fill="currentColor" />
    </svg>
  );
}

/** หน้าเปิดเว็บ: น้ำเติมโลโก้จนเต็ม แล้วคลื่นกวาดขึ้นเผยหน้าเว็บ (แสดงครั้งเดียวต่อการเปิดเบราว์เซอร์) */
export default function Splash() {
  const [stage, setStage] = useState<"fill" | "reveal" | "done">("fill");
  const water = useRef<HTMLDivElement>(null);
  const curtain = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (sessionStorage.getItem(SPLASH_KEY) || still) {
      setStage("done");
      return;
    }
    let cancelled = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const move = (el: HTMLElement, from: string, to: string, duration: number, easing: string) =>
      el.animate([{ transform: from }, { transform: to }], { duration, easing, fill: "forwards" }).finished;

    async function play() {
      await move(water.current!, "translateY(100%)", "translateY(0)", 1500, "ease-in-out");
      await wait(350);
      await move(curtain.current!, "translateY(100vh)", "translateY(-60px)", 700, "cubic-bezier(.6,0,.4,1)");
      if (cancelled) return;
      setStage("reveal");
      await move(curtain.current!, "translateY(-60px)", "translateY(calc(-100vh - 120px))", 750, "cubic-bezier(.6,0,.4,1)");
      if (cancelled) return;
      sessionStorage.setItem(SPLASH_KEY, "1");
      setStage("done");
    }
    play().catch(() => setStage("done"));

    return () => {
      cancelled = true;
    };
  }, []);

  function skip() {
    sessionStorage.setItem(SPLASH_KEY, "1");
    setStage("done");
  }

  if (stage === "done") return null;

  return (
    <div className="splash fixed inset-0 z-50 overflow-hidden" onClick={skip}>
      {stage === "fill" && (
        <div className="splash-bg absolute inset-0 flex flex-col items-center justify-center">
          <div className="float relative h-36 w-36 overflow-hidden rounded-[2.6rem] bg-[#f3eefe] shadow-[0_18px_40px_-14px_#a78bfa]">
            <div ref={water} className="absolute inset-0 translate-y-full">
              <svg viewBox="0 0 320 40" preserveAspectRatio="none" aria-hidden className="wave-move absolute -top-4 left-0 h-5 w-[200%]">
                <path d="M0 20Q20 0 40 20T80 20T120 20T160 20T200 20T240 20T280 20T320 20V40H0Z" fill="#ffb3cb" />
              </svg>
              <div className="h-full bg-gradient-to-b from-[#ffb3cb] via-[#c9b6ff] to-[#9fd4ff]" />
            </div>
            <svg viewBox="0 0 64 64" aria-hidden className="absolute inset-0 h-full w-full">
              <Lock />
            </svg>
          </div>
          <p className="rise mt-5 text-3xl font-bold text-[#3b2f63]">Smart Locker</p>
          <p className="text-sm text-[#7c6aa8]">ฝากไว้กับน้องตู้ อุ่นใจทุกครั้ง</p>
        </div>
      )}
      <div ref={curtain} className="absolute inset-x-0 top-0 translate-y-[100vh]">
        <Edge d={TOP} className="-mb-px text-[#ffb3cb]" />
        <div className="h-screen bg-gradient-to-b from-[#ffb3cb] via-[#c9b6ff] to-[#b9ddff]" />
        <Edge d={BOTTOM} className="-mt-px text-[#b9ddff]" />
      </div>
    </div>
  );
}
