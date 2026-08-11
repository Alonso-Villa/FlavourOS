import {
  AnalyticsEvent,
  Category,
  DashboardSnapshot,
  Dish,
  Restaurant,
  SubscriptionTier,
} from "@/types";

const now = new Date().toISOString();

export const seedRestaurant: Restaurant = {
  id: "restaurant_qbiche",
  ownerId: "demo_owner",
  slug: "qbiche",
  name: "Qbiche BBQ Ranch",
  logo: "https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=240&q=80",
  coverImage:
    "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1800&q=85",
  coverVideo: "",
  primaryColor: "#A30000",
  secondaryColor: "#0A487B",
  backgroundColor: "#F7F8FA",
  titleColor: "#323232",
  subtitleColor: "#737373",
  buttonColor: "#A30000",
  containerColor: "#FFFFFF",
  fontFamily: "Poppins",
  menuStyle: "editorial",
  description:
    "Wood-fired ranch barbecue with coastal Latin energy, seasonal sides, and a cocktail list built for slow evenings.",
  socialLinks: {
    instagram: "https://www.instagram.com/",
    facebook: "https://www.facebook.com/",
    linkedin: "",
    custom: [
      {
        id: "social_private_events",
        label: "Private events",
        url: "https://example.com/private-events",
      },
    ],
  },
  actionLinks: [
    {
      id: "action_reservations",
      label: "Reservations",
      url: "https://www.opentable.com/",
    },
    {
      id: "action_order_online",
      label: "Order online",
      url: "https://www.toasttab.com/",
    },
  ],
  plan: SubscriptionTier.Growth,
  subscriptionPlan: SubscriptionTier.Growth,
  subscriptionStatus: "active",
  storageUsedBytes: 0,
  isActive: true,
  createdAt: now,
  updatedAt: now,
};

export const seedCategories: Category[] = [
  {
    id: "cat_drinks",
    restaurantId: seedRestaurant.id,
    name: "Drinks",
    description: "Bright cocktails, ranch teas, and zero-proof refreshers.",
    sortOrder: 1,
    isVisible: true,
    createdAt: now,
  },
  {
    id: "cat_starters",
    restaurantId: seedRestaurant.id,
    name: "Starters",
    description: "Small plates built around smoke, citrus, and crunch.",
    sortOrder: 2,
    isVisible: true,
    createdAt: now,
  },
  {
    id: "cat_mains",
    restaurantId: seedRestaurant.id,
    name: "Main Courses",
    description: "Slow-smoked cuts, grilled seafood, and ranch classics.",
    sortOrder: 3,
    isVisible: true,
    createdAt: now,
  },
  {
    id: "cat_desserts",
    restaurantId: seedRestaurant.id,
    name: "Desserts",
    description: "Warm, rich, and made for sharing.",
    sortOrder: 4,
    isVisible: true,
    createdAt: now,
  },
];

export const seedDishes: Dish[] = [
  {
    id: "dish_ranch_margarita",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_drinks",
    name: "Ranch Margarita",
    subtitle: "Smoked salt, lime, agave",
    description:
      "Blanco tequila shaken cold with fresh lime, orange bitters, agave, and a smoked chile salt rim.",
    imageUrl:
      "https://images.unsplash.com/photo-1605270012917-bf157c5a9541?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 14,
    isAvailable: true,
    isFeatured: true,
    sortOrder: 1,
    createdAt: now,
  },
  {
    id: "dish_hibiscus_tea",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_drinks",
    name: "Hibiscus Ranch Tea",
    subtitle: "Tamarind, mint, citrus",
    description:
      "A zero-proof cooler with hibiscus, tamarind, mint, and sparkling citrus.",
    imageUrl:
      "https://images.unsplash.com/photo-1622597467836-f3285f2131b8?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 9,
    isAvailable: true,
    isFeatured: false,
    sortOrder: 2,
    createdAt: now,
  },
  {
    id: "dish_elote_ribs",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_starters",
    name: "Elote Riblets",
    subtitle: "Cotija, ancho butter",
    description:
      "Charred corn riblets brushed with ancho butter, cotija, lime, and a cilantro dust.",
    imageUrl:
      "https://images.unsplash.com/photo-1625938144755-652e08e359b7?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 12,
    isAvailable: true,
    isFeatured: false,
    sortOrder: 1,
    createdAt: now,
  },
  {
    id: "dish_brisket_tostadas",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_starters",
    name: "Brisket Tostadas",
    subtitle: "Avocado crema, pickled onion",
    description:
      "Crisp blue corn tostadas stacked with smoked brisket, avocado crema, radish, and pickled onion.",
    imageUrl:
      "https://images.unsplash.com/photo-1611250188496-e966043a0629?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 16,
    isAvailable: true,
    isFeatured: true,
    sortOrder: 2,
    createdAt: now,
  },
  {
    id: "dish_oak_brisket",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_mains",
    name: "Oak-Smoked Brisket Plate",
    subtitle: "12-hour smoke, ranch beans",
    description:
      "Prime brisket smoked over oak, served with ranch beans, pickles, onions, and a warm flour tortilla.",
    imageUrl:
      "https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=900&q=80",
    videoUrl: "https://player.vimeo.com/video/824804225",
    price: 29,
    isAvailable: true,
    isFeatured: true,
    sortOrder: 1,
    createdAt: now,
  },
  {
    id: "dish_grilled_snapper",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_mains",
    name: "Grilled Snapper Veracruz",
    subtitle: "Tomato, olive, caper",
    description:
      "Whole grilled snapper finished with tomato, olive, caper, charred lemon, and herbs.",
    imageUrl:
      "https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 34,
    isAvailable: true,
    isFeatured: false,
    sortOrder: 2,
    createdAt: now,
  },
  {
    id: "dish_smoked_mushroom",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_mains",
    name: "Smoked Mushroom Asado",
    subtitle: "Coal-roasted vegetables",
    description:
      "King oyster mushrooms smoked and seared with salsa macha, coal-roasted vegetables, and herbs.",
    imageUrl:
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 24,
    isAvailable: true,
    isFeatured: false,
    sortOrder: 3,
    createdAt: now,
  },
  {
    id: "dish_churro_bread",
    restaurantId: seedRestaurant.id,
    categoryId: "cat_desserts",
    name: "Churro Bread Pudding",
    subtitle: "Cajeta, cinnamon cream",
    description:
      "Custardy bread pudding with churro sugar, warm cajeta, and cinnamon cream.",
    imageUrl:
      "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=900&q=80",
    videoUrl: "",
    price: 11,
    isAvailable: true,
    isFeatured: false,
    sortOrder: 1,
    createdAt: now,
  },
];

export const seedAnalytics: AnalyticsEvent[] = [
  {
    id: "analytics_1",
    restaurantId: seedRestaurant.id,
    eventType: "menu_view",
    timestamp: now,
  },
  {
    id: "analytics_2",
    restaurantId: seedRestaurant.id,
    eventType: "dish_click",
    dishId: "dish_oak_brisket",
    timestamp: now,
  },
  {
    id: "analytics_3",
    restaurantId: seedRestaurant.id,
    eventType: "category_click",
    categoryId: "cat_mains",
    timestamp: now,
  },
];

export const seedDashboardSnapshot: DashboardSnapshot = {
  restaurant: seedRestaurant,
  categories: seedCategories,
  dishes: seedDishes,
  analytics: seedAnalytics,
};

export const recentActivity = [
  "Menu QR downloaded for host stand",
  "Oak-Smoked Brisket Plate received 34 clicks",
  "Brand colors updated for weekend service",
  "Drinks category moved to first position",
];

export function getSeedRestaurantBySlug(slug: string) {
  if (slug === seedRestaurant.slug || ["okra", "samys"].includes(slug)) {
    return seedRestaurant;
  }

  return null;
}
