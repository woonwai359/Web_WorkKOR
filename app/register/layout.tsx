import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ลงทะเบียนใบหน้า",
  description: "ลงทะเบียนใบหน้าครั้งเดียว ใช้ได้กับตู้ทุกจุด",
  alternates: { canonical: "/register" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
