import type { MetadataRoute } from "next";
import { appUrl } from "../server/env.ts";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin"] }, sitemap: `${appUrl()}/sitemap.xml` };
}
