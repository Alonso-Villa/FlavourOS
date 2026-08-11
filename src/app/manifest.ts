import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.name,
    description: siteConfig.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FFFCF7",
    theme_color: "#1F2D60",
    icons: [
      {
        src: "/Icon.png",
        sizes: "1000x1000",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/Icon.png",
        sizes: "1000x1000",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
