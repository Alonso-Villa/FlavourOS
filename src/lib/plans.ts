import {
  AppPermission,
  FeatureFlag,
  PlanPermissions,
  SubscriptionTier,
  UserProfile,
  UserRole,
} from "@/types";

export const BYTES_IN_GB = 1024 * 1024 * 1024;

export const PLAN_ORDER = [
  SubscriptionTier.Starter,
  SubscriptionTier.Growth,
  SubscriptionTier.Premium,
  SubscriptionTier.Partner,
  SubscriptionTier.Enterprise,
] as const;

export const SELF_SERVE_PLAN_ORDER = [
  SubscriptionTier.Starter,
  SubscriptionTier.Growth,
  SubscriptionTier.Premium,
  SubscriptionTier.Partner,
] as const;

type PlanDetails = {
  name: SubscriptionTier;
  price: number;
  priceLabel?: string;
  headline: string;
  perfectFor: string[];
  stripePriceEnv?: string;
  features: string[];
  restrictions: string[];
  futureFlags: string[];
  permissions: PlanPermissions;
};

const starterPermissions: PlanPermissions = {
  restaurants: 1,
  staffUserLimit: 1,
  dishLimit: 75,
  categoryLimit: 10,
  storageBytes: 2 * BYTES_IN_GB,
  features: [
    FeatureFlag.QR,
  ],
  photos: true,
  qrCode: true,
  branding: true,
  basicAnalytics: true,
  videos: false,
  featuredDishes: false,
  staffUsers: false,
  dailySpecials: false,
  seasonalMenus: false,
  aiMenuDescriptions: false,
  aiTranslations: false,
  menuDuplication: false,
  prioritySupport: false,
  onlineOrdering: false,
  operationsWebPayments: false,
  cart: false,
  tableOrdering: false,
  pickupOrders: false,
  orderStatus: false,
  waiterNotifications: false,
  waiterDashboard: false,
  kitchenQueue: false,
  waiterCallButton: false,
  requestCheck: false,
  requestAssistance: false,
  requestWater: false,
  loyalty: false,
  promotions: false,
  coupons: false,
  customerProfiles: false,
  advancedAnalytics: false,
  revenueAnalytics: false,
  multiRestaurant: false,
  restaurantSwitcher: false,
  clientManagement: false,
  sharedMediaLibrary: false,
  bulkMenuUpdates: false,
  centralizedBilling: false,
  whiteLabelReports: false,
  hardwareBundle: false,
  remoteDeviceManagement: false,
  whiteGloveSetup: false,
};

const growthPermissions: PlanPermissions = {
  ...starterPermissions,
  staffUserLimit: 10,
  dishLimit: null,
  categoryLimit: null,
  storageBytes: 25 * BYTES_IN_GB,
  features: [
    FeatureFlag.QR,
    FeatureFlag.Videos,
    FeatureFlag.AI,
    FeatureFlag.AdvancedAnalytics,
    FeatureFlag.AdvancedBranding,
  ],
  videos: true,
  featuredDishes: true,
  staffUsers: true,
  dailySpecials: true,
  seasonalMenus: true,
  aiMenuDescriptions: true,
  aiTranslations: true,
  menuDuplication: true,
  prioritySupport: true,
  advancedAnalytics: true,
};

const premiumPermissions: PlanPermissions = {
  ...growthPermissions,
  storageBytes: null,
  features: [
    ...growthPermissions.features,
    FeatureFlag.Ordering,
    FeatureFlag.WaiterDashboard,
    FeatureFlag.KitchenQueue,
    FeatureFlag.RevenueAnalytics,
    FeatureFlag.TableOrdering,
    FeatureFlag.Loyalty,
    FeatureFlag.Promotions,
    FeatureFlag.CustomerProfiles,
  ],
  onlineOrdering: true,
  operationsWebPayments: true,
  cart: true,
  tableOrdering: true,
  pickupOrders: true,
  orderStatus: true,
  waiterNotifications: true,
  waiterDashboard: true,
  kitchenQueue: true,
  waiterCallButton: true,
  requestCheck: true,
  requestAssistance: true,
  requestWater: true,
  loyalty: true,
  promotions: true,
  coupons: true,
  customerProfiles: true,
  revenueAnalytics: true,
};

const partnerPermissions: PlanPermissions = {
  ...premiumPermissions,
  restaurants: 5,
  staffUserLimit: 50,
  features: [
    ...premiumPermissions.features,
    FeatureFlag.MultiRestaurant,
    FeatureFlag.SharedMedia,
  ],
  multiRestaurant: true,
  restaurantSwitcher: true,
  clientManagement: true,
  sharedMediaLibrary: true,
  bulkMenuUpdates: true,
  centralizedBilling: true,
  whiteLabelReports: true,
};

const enterprisePermissions: PlanPermissions = {
  ...partnerPermissions,
  restaurants: Number.POSITIVE_INFINITY,
  staffUserLimit: Number.POSITIVE_INFINITY,
  features: [
    ...partnerPermissions.features,
    FeatureFlag.HardwareBundle,
  ],
  hardwareBundle: true,
  remoteDeviceManagement: true,
  whiteGloveSetup: true,
};

export const PLAN_DETAILS: Record<SubscriptionTier, PlanDetails> = {
  [SubscriptionTier.Starter]: {
    name: SubscriptionTier.Starter,
    price: 15,
    headline: "Launch a beautiful QR menu for a small operation.",
    perfectFor: ["Food trucks", "Coffee shops", "Small restaurants"],
    stripePriceEnv: "STRIPE_STARTER_PRICE_ID",
    features: [
      "1 restaurant",
      "1 staff user",
      "Up to 75 dishes",
      "Up to 10 categories",
      "QR menu",
      "Beautiful responsive menu",
      "Logo and cover image",
      "Custom colors",
      "Basic theme",
      "Photo gallery",
      "Search",
      "Availability toggle",
      "Public menu URL",
      "Basic analytics",
      "2GB storage",
    ],
    restrictions: ["No videos", "No AI", "No ordering", "No multi-user"],
    futureFlags: [],
    permissions: starterPermissions,
  },
  [SubscriptionTier.Growth]: {
    name: SubscriptionTier.Growth,
    price: 49,
    headline: "Help restaurants sell more food with richer merchandising.",
    perfectFor: ["Growing restaurants", "Media-rich menus", "Active teams"],
    stripePriceEnv: "STRIPE_GROWTH_PRICE_ID",
    features: [
      "Everything in Starter",
      "Unlimited dishes",
      "Unlimited categories",
      "Up to 10 staff users",
      "Dish videos",
      "Featured dishes",
      "Daily specials",
      "Seasonal menus",
      "Advanced branding",
      "Custom fonts",
      "AI menu descriptions",
      "AI translation",
      "Advanced analytics",
      "Menu duplication",
      "Priority support",
      "25GB storage",
    ],
    restrictions: ["No ordering"],
    futureFlags: [],
    permissions: growthPermissions,
  },
  [SubscriptionTier.Premium]: {
    name: SubscriptionTier.Premium,
    price: 199,
    headline: "Add ordering, operations, marketing, and revenue analytics.",
    perfectFor: ["Full-service restaurants", "Table ordering", "Operations teams"],
    stripePriceEnv: "STRIPE_PREMIUM_PRICE_ID",
    features: [
      "Everything in Growth",
      "Cart",
      "Table ordering",
      "QR code per table",
      "Pickup orders",
      "Order status",
      "Waiter dashboard",
      "Kitchen queue architecture",
      "Waiter call button",
      "Request check, assistance, and water",
      "Loyalty system",
      "Promotions and coupons",
      "Customer profiles",
      "Sales dashboard",
      "Revenue and peak hours",
      "Popular dishes",
      "Abandoned orders",
      "Unlimited storage",
    ],
    restrictions: [],
    futureFlags: ["POS", "Reservations", "Inventory"],
    permissions: premiumPermissions,
  },
  [SubscriptionTier.Partner]: {
    name: SubscriptionTier.Partner,
    price: 299,
    headline: "Agency plan for managing multiple restaurant clients.",
    perfectFor: ["Agencies", "Restaurant groups", "Client management"],
    stripePriceEnv: "STRIPE_PARTNER_PRICE_ID",
    features: [
      "Everything in Premium",
      "Up to 5 restaurants",
      "Single dashboard",
      "Restaurant switcher",
      "Client management",
      "Invite restaurant owners",
      "Invite staff",
      "Cross restaurant analytics",
      "Shared media library",
      "Bulk menu updates",
      "Centralized billing",
      "White label reports",
      "Unlimited storage",
    ],
    restrictions: [],
    futureFlags: ["Configurable restaurant limits", "Agency dashboard"],
    permissions: partnerPermissions,
  },
  [SubscriptionTier.Enterprise]: {
    name: SubscriptionTier.Enterprise,
    price: 500,
    priceLabel: "Contact sales",
    headline: "Enterprise plan for hardware, rollout, and white-glove support.",
    perfectFor: ["Enterprise operators", "Hardware rollouts", "Multi-location teams"],
    features: [
      "Everything in Partner",
      "Flutter hardware bundle",
      "Android tablets",
      "Charging stations",
      "Protective cases",
      "Remote device management",
      "Kiosk mode architecture",
      "Automatic updates architecture",
      "Hardware replacement",
      "White glove setup",
      "Menu migration",
      "Installation",
      "Training",
      "Priority support",
      "Quarterly reviews",
      "Unlimited storage",
    ],
    restrictions: [],
    futureFlags: ["Flutter hardware app", "Device management", "Kiosk mode"],
    permissions: enterprisePermissions,
  },
};

export const ROLE_PERMISSIONS: Record<UserRole, AppPermission[]> = {
  [UserRole.SuperAdmin]: Object.values(AppPermission),
  [UserRole.Partner]: [
    AppPermission.ManageMultipleRestaurants,
    AppPermission.InviteOwners,
    AppPermission.InviteStaff,
    AppPermission.SwitchRestaurants,
    AppPermission.ManageClientBilling,
    AppPermission.AccessAgencyDashboard,
    AppPermission.ManageDelegates,
    AppPermission.ManageRestaurant,
    AppPermission.ManageBilling,
    AppPermission.ManageBranding,
    AppPermission.ManageMenu,
    AppPermission.ManageStaff,
    AppPermission.ManageAnalytics,
    AppPermission.ManageDishes,
    AppPermission.ManageCategories,
    AppPermission.ManageAvailability,
    AppPermission.ManageSpecials,
    AppPermission.ManageOrders,
    AppPermission.ViewRevenue,
    AppPermission.UseAI,
    AppPermission.UploadVideos,
  ],
  [UserRole.Owner]: [
    AppPermission.ManageDelegates,
    AppPermission.ManageRestaurant,
    AppPermission.ManageBilling,
    AppPermission.ManageBranding,
    AppPermission.ManageMenu,
    AppPermission.ManageStaff,
    AppPermission.ManageAnalytics,
    AppPermission.ManageDishes,
    AppPermission.ManageCategories,
    AppPermission.ManageAvailability,
    AppPermission.ManageSpecials,
    AppPermission.ManageOrders,
    AppPermission.ViewRevenue,
    AppPermission.UseAI,
    AppPermission.UploadVideos,
  ],
  [UserRole.Delegate]: [],
  [UserRole.Manager]: [
    AppPermission.ManageMenu,
    AppPermission.ManageAnalytics,
    AppPermission.ManageDishes,
    AppPermission.ManageCategories,
    AppPermission.ManageAvailability,
    AppPermission.ManageSpecials,
    AppPermission.UseAI,
    AppPermission.UploadVideos,
  ],
  [UserRole.Staff]: [
    AppPermission.ManageAvailability,
    AppPermission.ManageSpecials,
    AppPermission.ManageOrders,
  ],
};

export const FUTURE_MODULES = [
  "Kitchen",
  "POS",
  "Reservations",
  "Inventory",
  "Staff Scheduling",
  "Loyalty",
  "Gift Cards",
  "Delivery Integrations",
  "Flutter Hardware",
] as const;

export function normalizeSubscriptionTier(value: unknown): SubscriptionTier {
  return PLAN_ORDER.find((plan) => plan === value) || SubscriptionTier.Starter;
}

export function getPlanDetails(plan: SubscriptionTier | string | null | undefined) {
  return PLAN_DETAILS[normalizeSubscriptionTier(plan)];
}

export function isSelfServePlan(plan: SubscriptionTier | string | null | undefined) {
  return normalizeSubscriptionTier(plan) !== SubscriptionTier.Enterprise;
}

export function canUse(
  plan: SubscriptionTier | string | null | undefined,
  permission: keyof PlanPermissions,
) {
  return Boolean(getPlanDetails(plan).permissions[permission]);
}

export function hasFeature(
  plan: SubscriptionTier | string | null | undefined,
  feature: FeatureFlag,
) {
  return getPlanDetails(plan).permissions.features.includes(feature);
}

export function getRole(profile?: Pick<UserProfile, "role"> | null) {
  return profile?.role || UserRole.Owner;
}

export function getDefaultRoleForPlan(plan: SubscriptionTier | string | null | undefined) {
  const normalized = normalizeSubscriptionTier(plan);

  if (
    normalized === SubscriptionTier.Partner ||
    normalized === SubscriptionTier.Enterprise
  ) {
    return UserRole.Partner;
  }

  return UserRole.Owner;
}

export function hasPermission(
  profile: Pick<UserProfile, "role" | "permissions"> | null | undefined,
  permission: AppPermission,
) {
  const role = getRole(profile);

  return (
    ROLE_PERMISSIONS[role].includes(AppPermission.ManageEverything) ||
    ROLE_PERMISSIONS[role].includes(permission) ||
    Boolean(profile?.permissions?.includes(permission))
  );
}

export function canUploadVideos(
  plan: SubscriptionTier | string | null | undefined,
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasFeature(plan, FeatureFlag.Videos) && hasPermission(profile, AppPermission.UploadVideos);
}

export function canAccessAI(
  plan: SubscriptionTier | string | null | undefined,
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasFeature(plan, FeatureFlag.AI) && hasPermission(profile, AppPermission.UseAI);
}

export function canManageOrders(
  plan: SubscriptionTier | string | null | undefined,
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return (
    hasFeature(plan, FeatureFlag.Ordering) &&
    hasPermission(profile, AppPermission.ManageOrders)
  );
}

export function canUseOperationsWebPayments(
  plan: SubscriptionTier | string | null | undefined,
) {
  return canUse(plan, "operationsWebPayments");
}

export function canManageMultipleRestaurants(
  plan: SubscriptionTier | string | null | undefined,
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return (
    hasFeature(plan, FeatureFlag.MultiRestaurant) &&
    hasPermission(profile, AppPermission.ManageMultipleRestaurants)
  );
}

export function canInviteStaff(
  plan: SubscriptionTier | string | null | undefined,
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return canUse(plan, "staffUsers") && hasPermission(profile, AppPermission.InviteStaff);
}

export function canViewRevenue(
  plan: SubscriptionTier | string | null | undefined,
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return (
    hasFeature(plan, FeatureFlag.RevenueAnalytics) &&
    hasPermission(profile, AppPermission.ViewRevenue)
  );
}

export function canManageBilling(
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasPermission(profile, AppPermission.ManageBilling);
}

export function canManageDelegates(
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  const role = getRole(profile);

  return (
    [UserRole.SuperAdmin, UserRole.Partner, UserRole.Owner].includes(role) &&
    hasPermission(profile, AppPermission.ManageDelegates)
  );
}

export function canManageBranding(
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasPermission(profile, AppPermission.ManageBranding);
}

export function canManageRestaurant(
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasPermission(profile, AppPermission.ManageRestaurant);
}

export function canManageMenu(
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasPermission(profile, AppPermission.ManageMenu);
}

export function canViewAnalytics(
  profile?: Pick<UserProfile, "role" | "permissions"> | null,
) {
  return hasPermission(profile, AppPermission.ManageAnalytics);
}

export function canUploadWithinStorage({
  plan,
  storageUsedBytes = 0,
  uploadBytes = 0,
}: {
  plan: SubscriptionTier | string | null | undefined;
  storageUsedBytes?: number;
  uploadBytes?: number;
}) {
  const limit = getPlanDetails(plan).permissions.storageBytes;

  return limit === null || storageUsedBytes + uploadBytes <= limit;
}

export function planFromValue(value: FormDataEntryValue | string | null) {
  return normalizeSubscriptionTier(String(value || ""));
}
