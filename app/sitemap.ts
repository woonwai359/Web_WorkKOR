import type { MetadataRoute } from "next";
import { appUrl } from "../server/env.ts";

// เฉพาะหน้าที่เปิดดูได้โดยไม่ต้องเข้าสู่ระบบ
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/login"].map((path) => ({ url: new URL(path, appUrl()).href }));
}
