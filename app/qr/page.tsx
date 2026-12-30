import type { Metadata } from "next";
import { PageTitle } from "../_components/ui";

export const metadata: Metadata = {
  title: "QR code เข้าเว็บ",
  description: "สแกน QR code เพื่อเปิดเว็บตู้ล็อกเกอร์อัจฉริยะ",
  alternates: { canonical: "/qr" },
};

// รูปสร้างไว้แล้วใน public/qr.svg และ qr.png ถ้าเปลี่ยนโดเมนต้องสร้างใหม่
export default function Qr() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="pin" title="สแกนเข้าเว็บ" sub="เปิดกล้องมือถือ แล้วส่องที่ QR code" />
      <div className="card text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/qr.svg" alt="QR code เปิดเว็บ web-work-kor.vercel.app" width={320} height={320} className="mx-auto w-full max-w-80 rounded-xl" />
        <p className="mt-3 font-bold break-all">web-work-kor.vercel.app</p>
        <a href="/qr.png" download="smart-locker-qr.png" className="btn mt-4">
          ดาวน์โหลดรูป
        </a>
      </div>
    </div>
  );
}
