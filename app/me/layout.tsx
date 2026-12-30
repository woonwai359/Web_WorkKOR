import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "บัญชีของฉัน",
  description: "แก้ชื่อ เบอร์โทร รูปโปรไฟล์ และรหัสผ่าน",
  alternates: { canonical: "/me" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
