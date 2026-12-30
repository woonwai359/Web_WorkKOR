"use client";

import { usePathname } from "next/navigation";

// เล่นแอนิเมชันเบาๆ ทุกครั้งที่เปลี่ยนหน้า
export default function Template({ children }: { children: React.ReactNode }) {
  // ยกเว้นแอดมิน: transform จะทำให้กรอบเต็มจอ (fixed) ยุบตาม
  return usePathname().startsWith("/admin") ? <>{children}</> : <div className="rise">{children}</div>;
}
