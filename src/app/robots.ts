import type { MetadataRoute } from "next";
import { getSiteUrl, siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/menu/"],
      disallow: ["/api/", "/dashboard/", "/login", "/register", "/forgot-password"],
    },
    sitemap: siteUrl("/sitemap.xml"),
    host: getSiteUrl(),
  };
}
