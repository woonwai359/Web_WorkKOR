import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ตู้ของฉัน",
  description: "ดูของที่ฝาก เวลาที่เหลือ และประวัติการใช้งาน",
  alternates: { canonical: "/my" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
