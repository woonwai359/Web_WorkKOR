"use client";

import { useState } from "react";

/** ช่องรหัสผ่านที่มีปุ่มน้องตู้: หลับตา = ซ่อนอยู่, ลืมตา = กำลังแสดง */
export default function PasswordInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);

  return (
    <span className="relative mt-1 block">
      <input {...props} type={show ? "text" : "password"} className="field pr-14 font-normal" />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-pressed={show}
        aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
        title={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
        className="absolute top-1/2 right-1.5 grid h-9 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-lg transition hover:bg-tint active:scale-90"
      >
        <svg key={String(show)} viewBox="0 0 40 32" className="pop h-7 w-9" aria-hidden>
          <rect x="4" y="2" width="32" height="28" rx="10" fill="#cfe0f5" stroke="#1f2a3d" strokeWidth="2" />
          {show ? (
            <g fill="#1f2a3d">
              <circle cx="14" cy="14" r="3.2" />
              <circle cx="26" cy="14" r="3.2" />
              <circle cx="15.2" cy="12.8" r="1.1" fill="#fff" />
              <circle cx="27.2" cy="12.8" r="1.1" fill="#fff" />
            </g>
          ) : (
            <path d="M11 14q3 3.5 6 0M23 14q3 3.5 6 0" fill="none" stroke="#1f2a3d" strokeWidth="2" strokeLinecap="round" />
          )}
          <ellipse cx="10.5" cy="20" rx="3" ry="2" fill="#f9a8c0" />
          <ellipse cx="29.5" cy="20" rx="3" ry="2" fill="#f9a8c0" />
          <path d={show ? "M17 21q3 4 6 0" : "M18 22h4"} fill="none" stroke="#1f2a3d" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </span>
  );
}
