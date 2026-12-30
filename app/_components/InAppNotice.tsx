"use client";

import { useEffect, useState } from "react";

/** เบราว์เซอร์ในแอป LINE, Facebook, Instagram มักเปิดกล้องไม่ได้ และ Google ไม่ให้ล็อกอิน */
export default function InAppNotice() {
  const [app, setApp] = useState("");

  useEffect(() => {
    const agent = navigator.userAgent;
    setApp(/\bLine\//i.test(agent) ? "LINE" : /FBAN|FBAV|FB_IAB/.test(agent) ? "Facebook" : /Instagram/.test(agent) ? "Instagram" : "");
  }, []);

  if (!app) return null;
  return (
    <p role="alert" className="my-3 rounded-lg bg-amber-100 px-3 py-2 text-sm font-bold text-amber-900">
      คุณกำลังเปิดในแอป {app} ซึ่งอาจล็อกอิน Google หรือเปิดกล้องไม่ได้ ให้กดเมนูแล้วเลือกเปิดใน Chrome หรือ Safari
    </p>
  );
}
