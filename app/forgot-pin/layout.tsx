import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ตั้ง PIN ใหม่",
  description: "ลืม PIN ยืนยันด้วยใบหน้าแล้วตั้ง PIN ใหม่ได้ทันที",
  alternates: { canonical: "/forgot-pin" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
