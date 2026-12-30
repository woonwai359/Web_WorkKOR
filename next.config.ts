import type { NextConfig } from "next";

const config: NextConfig = {
  // กำหนดค่าเสมอ โค้ดโหมดโชว์จึงถูกตัดออกตอน build เมื่อไม่ได้ใช้
  env: { NEXT_PUBLIC_DEMO: process.env.NEXT_PUBLIC_DEMO ?? "" },
  poweredByHeader: false,
  async headers() {
    // โมเดลจดจำใบหน้า 7 MB แทบไม่เปลี่ยน ให้เบราว์เซอร์เก็บไว้ ถ้าเปลี่ยนโมเดลให้เปลี่ยนชื่อไฟล์
    return [{ source: "/models/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  serverExternalPackages: ["mysql2", "nodemailer", "bcryptjs"],
  // เปิดผ่าน 127.0.0.1 แล้วหน้าจะค้าง "กำลังโหลด" และล็อกอิน Google ไม่ผ่าน จึงส่งไป localhost
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: "127.0.0.1" }],
        destination: "http://localhost:3000/:path*",
        permanent: false,
      },
    ];
  },
};

export default config;
