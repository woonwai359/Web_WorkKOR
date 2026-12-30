"use client";

import { useEffect, useRef, useState } from "react";

export type Mood = "happy" | "cheer" | "sleep" | "think";

const INK = "#1f2a3d";

/** น้องตู้: ตัวการ์ตูนประจำเว็บ ตามองตามเมาส์และกะพริบตาได้ */
export default function Mascot({ mood = "happy", className = "w-40" }: { mood?: Mood; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const dx = e.clientX - (box.left + box.width / 2);
      const dy = e.clientY - (box.top + box.height / 2);
      const length = Math.hypot(dx, dy) || 1;
      setLook({ x: (dx / length) * 4, y: (dy / length) * 3 });
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  return (
    <svg ref={svg} viewBox="0 0 200 210" className={`shrink-0 ${className}`} aria-hidden>
      <ellipse cx="100" cy="200" rx="62" ry="7" fill={INK} opacity="0.12" />
      <g className="float">
        <path d="M70 176v16M130 176v16" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        {/* แขน */}
        <path d={mood === "cheer" ? "M40 98L16 66" : "M40 112L18 132"} stroke={INK} strokeWidth="8" strokeLinecap="round" />
        <path className={mood === "happy" ? "wave" : undefined} d={mood === "sleep" ? "M160 112l22 20" : "M160 98l24-30"} stroke={INK} strokeWidth="8" strokeLinecap="round" />
        <rect x="38" y="22" width="124" height="158" rx="26" fill="#cfe0f5" stroke={INK} strokeWidth="5" />
        <rect x="52" y="38" width="96" height="124" rx="16" fill="#fff" stroke={INK} strokeWidth="3.5" />
        <path d="M70 50h60M70 58h60" stroke="#cfe0f5" strokeWidth="4" strokeLinecap="round" />
        <circle cx="100" cy="22" r="7" fill={mood === "sleep" ? "#94a3b8" : "#34d399"} stroke={INK} strokeWidth="3" />

        {mood === "sleep" ? (
          <path d="M72 92q8 7 16 0M112 92q8 7 16 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        ) : mood === "cheer" ? (
          <path d="M72 94q8-10 16 0M112 94q8-10 16 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        ) : (
          <g transform={`translate(${look.x} ${look.y})`}>
            <g className="blink">
              <circle cx="80" cy="90" r="7" fill={INK} />
              <circle cx="120" cy="90" r="7" fill={INK} />
              <circle cx="82.5" cy="87.5" r="2.2" fill="#fff" />
              <circle cx="122.5" cy="87.5" r="2.2" fill="#fff" />
            </g>
          </g>
        )}

        <ellipse cx="68" cy="108" rx="9" ry="5.5" fill="#f9a8c0" />
        <ellipse cx="132" cy="108" rx="9" ry="5.5" fill="#f9a8c0" />
        {mood === "cheer" ? (
          <path d="M86 108q14 22 28 0z" fill="#e2648a" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        ) : mood === "think" ? (
          <path d="M90 116h20" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        ) : (
          <path d="M87 110q13 13 26 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        )}

        <rect x="87" y="134" width="26" height="19" rx="5" fill="#fcd34d" stroke={INK} strokeWidth="3" />
        <path d="M92 134v-4a8 8 0 0116 0v4" fill="none" stroke={INK} strokeWidth="3" />
      </g>
    </svg>
  );
}

export const TIPS = [
  "สวัสดีครับ วันนี้ฝากอะไรดี",
  "อย่าบอก PIN กับคนที่ไม่ไว้ใจนะครับ",
  "ลืม PIN ไม่เป็นไร สแกนหน้าตั้งใหม่ได้",
  "ฝากได้สูงสุด 24 ชั่วโมงครับ",
  "ก่อนกลับ อย่าลืมปิดประตูให้สนิท",
];

/** น้องตู้พูดได้: กดแล้วเปลี่ยนคำแนะนำ */
export function TalkingMascot({ className, layout = "mx-auto items-center" }: { className?: string; layout?: string }) {
  const [tip, setTip] = useState(0);

  return (
    <button type="button" onClick={() => setTip((tip + 1) % TIPS.length)} className={`group flex cursor-pointer flex-col justify-between ${layout}`} aria-label="กดเพื่อฟังคำแนะนำจากน้องตู้">
      <span key={tip} role="status" className="pop relative mb-3 rounded-2xl bg-white px-4 py-2 text-sm font-bold text-ink shadow-md">
        {TIPS[tip]}
        <span className="absolute right-12 -bottom-1.5 h-3 w-3 rotate-45 bg-white" />
      </span>
      <span className="transition group-hover:scale-105 group-active:scale-95">
        <Mascot className={className} />
      </span>
    </button>
  );
}
