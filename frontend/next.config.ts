import type { NextConfig } from "next";

// เบราว์เซอร์เรียก /api ที่ localhost:3000 แล้ว Next ส่งต่อให้ Laravel (cookie อยู่โดเมนเดียวกัน)
const backend = process.env.BACKEND_URL ?? "http://localhost:8000";

const config: NextConfig = {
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
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default config;
