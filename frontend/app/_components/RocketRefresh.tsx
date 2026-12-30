"use client";

import { useEffect, useRef, useState } from "react";

const TRIGGER = 90; // ดึงถึงระยะนี้แล้วปล่อย จรวดจะออกตัว
const INK = "#3b2f63";

function Rocket({ power }: { power: number }) {
  return (
    <svg viewBox="0 0 60 96" className="h-20 w-14 overflow-visible" aria-hidden>
      {/* เปลวไฟยาวตามแรงดึง */}
      <g style={{ transform: `scaleY(${0.15 + power * 0.85})`, transformOrigin: "30px 66px" }}>
        <path d="M20 64Q30 108 40 64Z" fill="#ffb86b" />
        <path d="M25 64Q30 90 35 64Z" fill="#ffe27a" />
      </g>
      <path d="M17 42L4 66l15-4zM43 42l13 24-15-4z" fill="#ff9fbd" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M30 3C46 17 48 44 41 66H19C12 44 14 17 30 3Z" fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M30 3c6 5 10 11 12 17H18C20 14 24 8 30 3Z" fill="#c9b6ff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="30" cy="39" r="12" fill="#cfeaff" stroke={INK} strokeWidth="2.2" />
      <circle cx="26" cy="37.500" r="1.900" fill={INK} />
      <circle cx="34" cy="37.500" r="1.900" fill={INK} />
      <ellipse cx="22.500" cy="42" rx="2.4" ry="1.5" fill="#ff9fbd" />
      <ellipse cx="37.500" cy="42" rx="2.4" ry="1.5" fill="#ff9fbd" />
      <path d="M27 42.500q3 3.500 6 0" fill="none" stroke={INK} strokeWidth="1.700" strokeLinecap="round" />
    </svg>
  );
}

/** ดึงหน้าลง (นิ้วหรือเมาส์) หรือกดปุ่ม เพื่อรีเฟรช โดยมีจรวดน้อยบินขึ้น */
export default function RocketRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [height, setHeight] = useState(0);
  const [phase, setPhase] = useState<"idle" | "pull" | "launch" | "done">("idle");
  const rocket = useRef<HTMLDivElement>(null);
  const distance = useRef(0);
  const busy = useRef(false);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function launch() {
    if (busy.current) return;
    busy.current = true;
    setPhase("launch");
    setHeight(130);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [, reply] = await Promise.all([wait(still ? 0 : 800), refresh.current().then(() => true, () => false)]);
    if (reply && !still) {
      await rocket.current?.animate(
        [{ transform: "translateY(0)" }, { transform: "translateY(10px)", offset: 0.25 }, { transform: "translateY(-170px)" }],
        { duration: 700, easing: "ease-in", fill: "forwards" },
      ).finished;
    }
    setPhase("done");
    await wait(900);
    setHeight(0);
    setPhase("idle");
    rocket.current?.getAnimations().forEach((a) => a.cancel());
    busy.current = false;
  }

  const start = useRef(launch);
  start.current = launch;

  useEffect(() => {
    let origin: number | null = null;

    const begin = (y: number) => {
      origin = !busy.current && window.scrollY <= 0 ? y : null;
      distance.current = 0;
    };
    const move = (y: number, e: Event) => {
      if (origin === null) return;
      const pulled = (y - origin) * 0.55;
      if (pulled <= 4) return;
      e.preventDefault();
      distance.current = Math.min(pulled, 140);
      setPhase("pull");
      setHeight(distance.current);
    };
    const end = () => {
      if (origin === null) return;
      origin = null;
      if (distance.current >= TRIGGER) start.current();
      else if (distance.current > 0) {
        setHeight(0);
        setPhase("idle");
      }
      distance.current = 0;
    };

    const touchStart = (e: TouchEvent) => begin(e.touches[0].clientY);
    const touchMove = (e: TouchEvent) => move(e.touches[0].clientY, e);
    // เมาส์: ไม่เริ่มบนปุ่มหรือลิงก์ จะได้ยังกดได้ตามปกติ
    const mouseDown = (e: MouseEvent) => {
      if (e.button === 0 && !(e.target as Element).closest("a,button,input,select,summary,label,iframe,header,nav")) begin(e.clientY);
    };
    const mouseMove = (e: MouseEvent) => move(e.clientY, e);

    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    window.addEventListener("mousedown", mouseDown);
    window.addEventListener("mousemove", mouseMove);
    window.addEventListener("mouseup", end);
    // ปิดการดึงรีเฟรชของเบราว์เซอร์เฉพาะหน้านี้ จะได้ไม่ซ้อนกัน
    document.documentElement.style.overscrollBehaviorY = "contain";

    return () => {
      window.removeEventListener("touchstart", touchStart);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
      window.removeEventListener("mousedown", mouseDown);
      window.removeEventListener("mousemove", mouseMove);
      window.removeEventListener("mouseup", end);
      document.documentElement.style.overscrollBehaviorY = "";
    };
  }, []);

  const power = Math.min(1, height / TRIGGER);
  const message = phase === "launch" ? "กำลังบินไปดูตู้…" : phase === "done" ? "อัปเดตแล้ว" : power >= 1 ? "ปล่อยเลย" : "ดึงลงอีกนิด";

  return (
    <>
      <div
        className={`relative -mt-2 overflow-hidden rounded-3xl bg-gradient-to-b from-[#c9b6ff] via-[#ffd0e0] to-[#fff1d6] select-none ${phase === "pull" ? "" : "transition-[height,margin] duration-500"} ${height ? "mb-4" : "mb-0"}`}
        style={{ height }}
      >
        {["top-3 left-6 h-2 w-2", "top-8 left-1/4 h-1.5 w-1.5", "top-4 right-1/4 h-1.5 w-1.5", "top-10 right-8 h-2.5 w-2.5", "top-16 left-10 h-1.5 w-1.5"].map((star, i) => (
          <span key={star} aria-hidden className={`twinkle absolute rounded-full bg-white ${star}`} style={{ animationDelay: `${-i * 0.5}s` }} />
        ))}
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <div ref={rocket} className={phase === "launch" ? "jitter" : undefined}>
            <Rocket power={phase === "launch" ? 1 : power} />
          </div>
          <p role="status" className="text-sm font-bold text-[#3b2f63]">
            {phase === "idle" ? "" : message}
          </p>
        </div>
      </div>
      <div className="mb-2 flex justify-end">
        <button type="button" onClick={launch} disabled={phase !== "idle"} className="btn-soft !min-h-9 !rounded-full !py-1 text-sm">
          รีเฟรชสถานะ
        </button>
      </div>
    </>
  );
}
