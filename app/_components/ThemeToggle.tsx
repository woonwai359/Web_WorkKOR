"use client";

import { useEffect, useState } from "react";

export const THEME_KEY = "theme";

/** ปุ่มสลับโหมด: ดวงอาทิตย์กลายเป็นพระจันทร์ (การเคลื่อนไหวอยู่ใน globals.css .theme-*) */
export default function ThemeToggle() {
  const [dark, setDark] = useState(false);

  // สคริปต์ใน layout ใส่คลาส dark ก่อนวาดหน้าแล้ว ที่นี่ใส่ซ้ำเผื่อถูกเขียนทับตอนหน้าเว็บเริ่มทำงาน
  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(THEME_KEY) === "dark";
    } catch {}
    document.documentElement.classList.toggle("dark", saved);
    setDark(saved);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {}
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={dark} aria-label="โหมดมืด" title={dark ? "เปลี่ยนเป็นโหมดสว่าง" : "เปลี่ยนเป็นโหมดมืด"} className="btn-soft !px-2.5">
      <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6 overflow-visible">
        <mask id="theme-moon">
          <path fill="#fff" d="M-6-6h36v36H-6z" />
          {/* วงกลมสีดำเลื่อนมาบังดวงอาทิตย์ ให้เหลือเป็นเสี้ยวพระจันทร์ */}
          <circle className="theme-bite" cx="12" cy="12" r="6.6" fill="#000" />
        </mask>
        <g className="theme-rays" stroke="#f5a300" strokeWidth="2" strokeLinecap="round">
          <path d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7" />
        </g>
        <circle className="theme-disc" cx="12" cy="12" r="5" mask="url(#theme-moon)" />
      </svg>
    </button>
  );
}
