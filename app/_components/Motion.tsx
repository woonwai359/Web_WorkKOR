"use client";

import { useEffect, useRef, useState } from "react";

/** เลื่อนขึ้นมาตอนเลื่อนถึง */
export function Reveal({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"plain" | "hidden" | "shown">("plain");

  useEffect(() => {
    // ส่วนที่เห็นอยู่แล้วไม่ต้องซ่อน จะได้ไม่กะพริบ
    if (box.current!.getBoundingClientRect().top < window.innerHeight) return;
    setState("hidden");
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setState("shown");
        observer.disconnect();
      }
    }, { threshold: 0.08 });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className={state === "hidden" ? "reveal-hidden" : state === "shown" ? "reveal-shown" : undefined}>
      {children}
    </div>
  );
}

/** ตัวเลขวิ่งนับไปหาค่าใหม่ */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const last = useRef(0);

  useEffect(() => {
    const from = last.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 700);
      const next = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      last.current = next;
      setShown(next);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{shown}</>;
}

/** วงแหวนนับเวลาฝากที่เหลือ เขียว → เหลือง → แดง */
export function TimeRing({ start, expires }: { start: string; expires: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const total = new Date(expires).getTime() - new Date(start).getTime();
  const left = Math.max(0, new Date(expires).getTime() - now);
  const part = total > 0 ? Math.min(1, left / total) : 0;
  const color = left > 12 * 3600_000 ? "#22c58b" : left > 3 * 3600_000 ? "#ffb020" : "#ff4d6d";
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");

  return (
    <div className="relative mx-auto my-3 h-44 w-44">
      <svg viewBox="0 0 120 120" aria-hidden className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-tint)" strokeWidth="11" />
        <circle cx="60" cy="60" r="52" fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - part} className="ring-fill" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-sm text-muted">{left ? "เหลือเวลา" : "เกินเวลาแล้ว"}</span>
        <b className="text-2xl tabular-nums">
          {two(left / 3600_000)}:{two((left / 60_000) % 60)}:{two((left / 1000) % 60)}
        </b>
      </div>
    </div>
  );
}

/** ตาชั่งเข็มแกว่ง */
export function Scale({ grams, max = 5000 }: { grams: number; max?: number }) {
  const angle = Math.min(1, grams / max) * 180 - 90;
  return (
    <svg viewBox="0 0 120 72" className="mx-auto w-40" role="img" aria-label={`ตาชั่ง ${(grams / 1000).toFixed(2)} กิโลกรัม`}>
      <path d="M10 62a50 50 0 0 1 100 0" fill="none" stroke="var(--color-tint)" strokeWidth="10" strokeLinecap="round" />
      {[-90, -45, 0, 45, 90].map((a) => (
        <path key={a} d="M60 17v7" stroke="var(--color-muted)" strokeWidth="2" transform={`rotate(${a} 60 62)`} />
      ))}
      <g className="needle" style={{ "--to": `${angle}deg` } as React.CSSProperties}>
        <path d="M57 62L60 20l3 42z" fill="#ff6f9c" />
      </g>
      <circle cx="60" cy="62" r="7" fill="#c9b6ff" stroke="#3b2f63" strokeWidth="2" />
    </svg>
  );
}

/** ประตูตู้แกว่งเปิด ของลอยเข้า (ฝาก) หรือออก (รับ) แล้วประตูปิด */
export function DoorShow({ mode }: { mode: "in" | "out" }) {
  return (
    <div aria-hidden className="door-scene relative mx-auto mt-4 h-28 w-24">
      <div className="absolute inset-0 rounded-xl border-[3px] border-[#3b2f63] bg-[#4a3f75]" />
      <div className={`door-box door-box-${mode} absolute bottom-3 left-1/2 -ml-6 h-10 w-12 rounded-md border-2 border-[#3b2f63] bg-[#ff9fbd]`}>
        <span className="absolute inset-y-0 left-1/2 -ml-1 w-2 bg-white" />
        <span className="absolute -top-2 left-1/2 -ml-3 h-2.5 w-6 rounded-t-full border-2 border-[#3b2f63] bg-[#ffd86b]" />
      </div>
      <div className="door-leaf absolute inset-0 rounded-xl border-[3px] border-[#3b2f63] bg-gradient-to-br from-[#d9ccff] to-[#bcd8ff]">
        <span className="absolute top-1/2 right-2 h-2.5 w-2.5 rounded-full bg-[#3b2f63]" />
      </div>
    </div>
  );
}
