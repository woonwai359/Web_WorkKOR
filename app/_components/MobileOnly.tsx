"use client";

import { useEffect, useState } from "react";

/** สแกนใบหน้าได้เฉพาะบนมือถือ เปิดจากคอมจะแสดง QR ให้ไปเปิดบนมือถือ */
export default function MobileOnly({ children }: { children: React.ReactNode }) {
  const [phone, setPhone] = useState<boolean | null>(null);

  useEffect(() => {
    const { userAgent, maxTouchPoints } = navigator;
    // iPad รุ่นใหม่บอกว่าตัวเองเป็น Mac แต่มีจอสัมผัส
    setPhone(/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1));
  }, []);

  if (phone === null) return null;
  if (phone) return <>{children}</>;
  return (
    <div className="text-center">
      <p className="text-lg font-bold">สแกนใบหน้าได้เฉพาะบนมือถือ</p>
      <p className="text-sm text-muted">ส่อง QR นี้ด้วยมือถือ เข้าสู่ระบบด้วยบัญชีเดิม แล้วกดกระดิ่งแจ้งเตือน</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/qr.svg" alt="QR code เปิดเว็บบนมือถือ" width={220} height={220} className="mx-auto mt-3 rounded-xl" />
    </div>
  );
}
