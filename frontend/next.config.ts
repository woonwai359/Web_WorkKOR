import type { NextConfig } from "next";

const config: NextConfig = {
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
