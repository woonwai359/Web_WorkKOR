import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "รับของ",
  description: "ยืนยันด้วย PIN และใบหน้าเพื่อเปิดตู้รับของ",
  alternates: { canonical: "/retrieve" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
