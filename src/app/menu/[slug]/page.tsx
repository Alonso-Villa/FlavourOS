import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicMenu } from "@/components/menu/public-menu";
import {
  getPublicMenuBySlug,
  getPublicRestaurantBySlug,
} from "@/lib/firebase/server-data";
import {
  getSeedRestaurantBySlug,
  seedCategories,
  seedDishes,
  seedRestaurant,
} from "@/lib/seed";
import { siteConfig } from "@/lib/seo";

export const dynamic = "force-dynamic";

const demoRestaurants = {
  okra: {
    name: "Okra Garden Table",
    description:
      "A polished vegetable-forward menu with live-fire proteins, herb cocktails, and seasonal desserts.",
    primaryColor: "#1F2D60",
    secondaryColor: "#363636",
    coverImage:
      "https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1800&q=85",
  },
  samys: {
    name: "Samy's Supper Club",
    description:
      "A modern supper club menu with grilled steaks, bright seafood, classic cocktails, and tableside desserts.",
    primaryColor: "#1F2D60",
    secondaryColor: "#363636",
    coverImage:
      "https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?auto=format&fit=crop&w=1800&q=85",
  },
};

function getDemoRestaurant(slug: string) {
  const restaurant = getSeedRestaurantBySlug(slug);

  if (!restaurant) {
    return null;
  }

  const demo = demoRestaurants[slug as keyof typeof demoRestaurants];

  return demo
    ? {
        ...seedRestaurant,
        ...demo,
        id: `restaurant_${slug}`,
        slug,
      }
    : restaurant;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const restaurant =
    (await getPublicRestaurantBySlug(slug)) || getDemoRestaurant(slug);

  if (!restaurant) {
    return {
      title: "Menu not found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const title = restaurant.name;
  const description =
    restaurant.description ||
    `Browse the ${restaurant.name} digital menu on FlavourOS.`;
  const canonical = `/menu/${restaurant.slug}`;
  const socialImage = restaurant.coverImage || siteConfig.ogImage.path;

  return {
    title: {
      absolute: title,
    },
    description,
    ...(restaurant.logo
      ? {
          icons: {
            icon: [{ url: restaurant.logo }],
            shortcut: [{ url: restaurant.logo }],
            apple: [{ url: restaurant.logo }],
          },
        }
      : {}),
    alternates: {
      canonical,
    },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      title,
      description,
      url: canonical,
      images: [
        {
          url: socialImage,
          alt: `${restaurant.name} menu`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage],
    },
  };
}

export default async function MenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const liveMenu = await getPublicMenuBySlug(slug);

  if (liveMenu) {
    return (
      <PublicMenu
        restaurant={liveMenu.restaurant}
        categories={liveMenu.categories}
        dishes={liveMenu.dishes}
      />
    );
  }

  const restaurant = getDemoRestaurant(slug);

  if (!restaurant) {
    notFound();
  }

  return (
    <PublicMenu
      restaurant={restaurant}
      categories={seedCategories.map((category) => ({
        ...category,
        restaurantId: restaurant.id,
      }))}
      dishes={seedDishes.map((dish) => ({
        ...dish,
        restaurantId: restaurant.id,
      }))}
    />
  );
}
