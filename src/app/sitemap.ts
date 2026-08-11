import type { MetadataRoute } from "next";
import { getPublicRestaurantSitemapEntries } from "@/lib/firebase/server-data";
import { seedRestaurant } from "@/lib/seed";
import { siteUrl } from "@/lib/seo";

export const revalidate = 3600;

const demoMenuSlugs = [seedRestaurant.slug, "okra", "samys"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const liveMenus = await getPublicRestaurantSitemapEntries().catch(() => []);
  const menuMap = new Map<string, Date | undefined>();

  demoMenuSlugs.forEach((slug) => menuMap.set(slug, now));
  liveMenus.forEach((entry) => {
    menuMap.set(
      entry.slug,
      entry.updatedAt ? new Date(entry.updatedAt) : undefined,
    );
  });

  return [
    {
      url: siteUrl("/"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    ...Array.from(menuMap.entries()).map(([slug, updatedAt]) => ({
      url: siteUrl(`/menu/${slug}`),
      lastModified: updatedAt || now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
