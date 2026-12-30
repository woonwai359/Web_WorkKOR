import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ฝากของ",
  description: "เลือกช่องตู้ที่ว่าง ตั้ง PIN และฝากของได้สูงสุด 24 ชั่วโมง",
  alternates: { canonical: "/deposit" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
