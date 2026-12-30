"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";

export type Tab = { href: string; icon: IconName; label: string };

const HEIGHT = 72; // ความสูงของแผ่นแท็บรวมส่วนเว้า
const TOP = 12; // ขอบบนของแถบ
const BALL = 44;

// แถบสีขาวที่เว้าลงตรงตำแหน่ง x (x = null คือแถบเรียบ)
function notch(width: number, x: number | null) {
  const flat = `M0 ${TOP}H${width}V${HEIGHT}H0Z`;
  if (x === null) return flat;
  return `M0 ${TOP}H${x - 46}C${x - 26} ${TOP} ${x - 30} 43 ${x} 43S${x + 26} ${TOP} ${x + 46} ${TOP}H${width}V${HEIGHT}H0Z`;
}

/** แท็บบาร์แบบ Liquid Notch: ลูกบอลและรอยเว้าไหลไปยังหน้าที่เลือก */
export default function TabBar({ tabs, path }: { tabs: Tab[]; path: string }) {
  const bar = useRef<HTMLElement>(null);
  const position = useRef<number | null>(null);
  const [width, setWidth] = useState(0);
  const [x, setX] = useState<number | null>(null);
  const active = tabs.findIndex((t) => t.href === path);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(bar.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width || active < 0) {
      position.current = null;
      setX(null);
      return;
    }
    const to = (width / tabs.length) * (active + 0.5);
    const from = position.current;
    if (from === null) {
      position.current = to;
      setX(to);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;

    const step = (now: number) => {
      const k = still ? 1 : Math.min(1, Math.max(0, (now - start) / 460));
      // เลยเป้าเล็กน้อยแล้วเด้งกลับ
      const eased = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
      position.current = from + (to - from) * eased;
      setX(position.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [active, width, tabs.length]);

  return (
    <nav ref={bar} aria-label="เมนูล่าง" className="fixed inset-x-0 bottom-0 z-20 lg:hidden">
      <div className="relative" style={{ height: HEIGHT }}>
        <svg width={width} height={HEIGHT} aria-hidden className="absolute inset-0 overflow-visible drop-shadow-[0_-3px_8px_rgb(31_42_61/0.12)]">
          <path d={notch(width, x)} style={{ fill: "var(--surface)" }} />
        </svg>
        {x !== null && (
          <span
            aria-hidden
            className="absolute left-0 rounded-full bg-brand shadow-[0_8px_14px_-4px_#1f4e86]"
            style={{ width: BALL, height: BALL, top: TOP + 1 - BALL / 2, transform: `translateX(${x - BALL / 2}px)` }}
          />
        )}
        <div className="absolute inset-x-0 bottom-0 flex" style={{ height: HEIGHT - TOP }}>
          {tabs.map((t, i) => (
            <Link key={t.href} href={t.href} aria-current={i === active ? "page" : undefined} className="relative flex flex-1 flex-col items-center justify-end pb-1 font-bold text-muted aria-[current=page]:text-brand">
              <span className={`transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none ${i === active && x !== null ? "-translate-y-[28px] text-white" : ""}`}>
                <Icon name={t.icon} className="h-[22px] w-[22px]" />
              </span>
              <span className="text-[13px] leading-4">{t.label}</span>
            </Link>
          ))}
        </div>
      </div>
      {/* เว้นขอบล่างของมือถือรุ่นที่มีแถบโฮม */}
      <div className="bg-white pb-[env(safe-area-inset-bottom)]" />
    </nav>
  );
}
