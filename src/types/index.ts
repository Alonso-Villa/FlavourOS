export enum SubscriptionTier {
  Starter = "Starter",
  Growth = "Growth",
  Premium = "Premium",
  Partner = "Partner",
  Enterprise = "Enterprise",
}

export enum UserRole {
  SuperAdmin = "SUPER_ADMIN",
  Partner = "PARTNER",
  Owner = "OWNER",
  Delegate = "DELEGATE",
  Manager = "MANAGER",
  Staff = "STAFF",
}

export enum AppPermission {
  ManageEverything = "manage_everything",
  ViewAllRestaurants = "view_all_restaurants",
  ManagePlans = "manage_plans",
  ViewPlatformAnalytics = "view_platform_analytics",
  ManageUsers = "manage_users",
  ManageDelegates = "manage_delegates",
  ManageRestaurant = "manage_restaurant",
  ManageBilling = "manage_billing",
  ManageBranding = "manage_branding",
  ManageMenu = "manage_menu",
  ManageStaff = "manage_staff",
  ManageAnalytics = "manage_analytics",
  ManageDishes = "manage_dishes",
  ManageCategories = "manage_categories",
  ManageAvailability = "manage_availability",
  ManageSpecials = "manage_specials",
  ManageOrders = "manage_orders",
  ManageMultipleRestaurants = "manage_multiple_restaurants",
  InviteOwners = "invite_owners",
  InviteStaff = "invite_staff",
  SwitchRestaurants = "switch_restaurants",
  ManageClientBilling = "manage_client_billing",
  AccessAgencyDashboard = "access_agency_dashboard",
  ViewRevenue = "view_revenue",
  UseAI = "use_ai",
  UploadVideos = "upload_videos",
  ManageHardware = "manage_hardware",
}

export enum FeatureFlag {
  QR = "qr",
  Videos = "videos",
  AI = "ai",
  Ordering = "ordering",
  MultiRestaurant = "multi_restaurant",
  WaiterDashboard = "waiter_dashboard",
  KitchenQueue = "kitchen_queue",
  RevenueAnalytics = "revenue_analytics",
  TableOrdering = "table_ordering",
  SharedMedia = "shared_media",
  HardwareBundle = "hardware_bundle",
  Loyalty = "loyalty",
  Promotions = "promotions",
  CustomerProfiles = "customer_profiles",
  AdvancedAnalytics = "advanced_analytics",
  AdvancedBranding = "advanced_branding",
}

export type FirestoreDate =
  | string
  | Date
  | number
  | {
      seconds: number;
      nanoseconds: number;
    };

export type AnalyticsEventType =
  | "menu_view"
  | "menu_location"
  | "dish_click"
  | "category_click"
  | "qr_download"
  | "subscription_started"
  | "subscription_changed"
  | "stripe_connect_started"
  | "stripe_connect_completed"
  | "stripe_connect_requirements_due"
  | "online_payments_enabled"
  | "checkout_started"
  | "checkout_payment_method_shown"
  | "checkout_payment_succeeded"
  | "checkout_payment_failed"
  | "table_order_submitted"
  | "table_order_abandoned";

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "unpaid";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  plan: SubscriptionTier;
  role?: UserRole;
  restaurantIds?: string[];
  partnerId?: string;
  permissions?: AppPermission[];
  stripeCustomerId?: string;
  createdAt: FirestoreDate;
}

export interface RestaurantLink {
  id: string;
  label: string;
  url: string;
}

export interface RestaurantSocialLinks {
  instagram: string;
  facebook: string;
  linkedin: string;
  custom: RestaurantLink[];
}

export type StripeConnectStatus =
  | "not_connected"
  | "onboarding_started"
  | "requirements_due"
  | "pending_verification"
  | "active"
  | "restricted"
  | "disabled";

export type RestaurantPaymentMode =
  | "pay_online_required"
  | "pay_online_optional"
  | "pay_at_restaurant";

export interface RestaurantStripeConnect {
  accountId?: string;
  status: StripeConnectStatus;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  currentlyDue: string[];
  eventuallyDue: string[];
  pastDue: string[];
  disabledReason?: string | null;
  country?: string;
  defaultCurrency?: string;
  onboardingStartedAt?: FirestoreDate;
  connectedAt?: FirestoreDate;
  lastSyncedAt?: FirestoreDate;
  paymentsEnabled: boolean;
  acceptTips: boolean;
  platformFeeBps?: number;
  minimumPlatformFeeCents?: number;
  statementDescriptor?: string;
  testMode: boolean;
}

export interface RestaurantOrderingConfig {
  tableOrdersEnabled: boolean;
  paymentMode: RestaurantPaymentMode;
  requireCustomerName?: boolean;
  requireCustomerPhone?: boolean;
}

export interface RestaurantTaxConfig {
  enabled: boolean;
  rateBps: number;
  label: string;
  pricesIncludeTax: boolean;
}

export interface RestaurantPublicPaymentConfig {
  onlinePaymentsAvailable: boolean;
  acceptTips: boolean;
  paymentMode: RestaurantPaymentMode;
  currency: string;
  serviceFeeBps?: number;
  tax?: {
    enabled: boolean;
    rateBps: number;
    label: string;
    pricesIncludeTax: boolean;
  };
}

export interface Restaurant {
  id: string;
  ownerId: string;
  partnerId?: string;
  slug: string;
  name: string;
  logo: string;
  coverImage: string;
  coverVideo?: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor?: string;
  titleColor?: string;
  subtitleColor?: string;
  buttonColor?: string;
  containerColor?: string;
  fontFamily: string;
  menuStyle: "editorial" | "minimal" | "immersive";
  description: string;
  socialLinks?: RestaurantSocialLinks;
  actionLinks?: RestaurantLink[];
  plan: SubscriptionTier;
  subscriptionPlan?: SubscriptionTier;
  subscriptionStatus?: SubscriptionStatus;
  locationId?: string;
  defaultCurrency?: string;
  ordering?: RestaurantOrderingConfig;
  tax?: RestaurantTaxConfig;
  serviceFeeBps?: number;
  stripeConnect?: RestaurantStripeConnect;
  /**
   * Server-projected checkout settings safe to include in the public menu.
   * The full Stripe Connect object is never included in public menu data.
   */
  publicPaymentConfig?: RestaurantPublicPaymentConfig;
  storageUsedBytes?: number;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
}

export interface Category {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  sortOrder: number;
  isVisible: boolean;
  createdAt: FirestoreDate;
}

export interface Dish {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  videoUrl: string;
  price: number;
  isAvailable: boolean;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: FirestoreDate;
}

export interface AnalyticsEvent {
  id: string;
  restaurantId: string;
  eventType: AnalyticsEventType;
  dishId?: string;
  categoryId?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  timestamp: FirestoreDate;
}

export interface RestaurantTable {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  seats: number;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
}

export type RestaurantOrderType = "pickup" | "table";
export type RestaurantOrderStatus =
  | "new"
  | "preparing"
  | "ready"
  | "ready_for_checkout"
  | "paid"
  | "completed"
  | "cancelled"
  | "abandoned";

export interface RestaurantOrderItem {
  dishId: string;
  name: string;
  quantity: number;
  /**
   * Legacy display price in major currency units. New payment orders use
   * unitPrice and lineTotal in integer minor units.
   */
  price: number;
  unitPrice?: number;
  lineTotal?: number;
  modifierOptionIds?: string[];
}

export type OrderPaymentStatus =
  | "not_required"
  | "awaiting_payment"
  | "processing"
  | "paid"
  | "failed"
  | "cancelled"
  | "partially_refunded"
  | "refunded";

export type OrderFulfillmentStatus =
  | "draft"
  | "submitted"
  | "accepted"
  | "preparing"
  | "ready"
  | "served"
  | "completed"
  | "cancelled"
  | "expired";

export interface OrderAmounts {
  currency: string;
  subtotal: number;
  tax: number;
  serviceFee: number;
  discount: number;
  tip: number;
  platformFee: number;
  total: number;
}

export interface OrderPayment {
  provider: "stripe";
  channel: "web";
  status: OrderPaymentStatus;
  connectedAccountId: string;
  paymentIntentId?: string;
  latestChargeId?: string;
  paymentMethodType?: string;
  amountAuthorized?: number;
  amountCaptured?: number;
  amountRefunded?: number;
  failureCode?: string;
  failureMessage?: string;
  paidAt?: FirestoreDate;
  failedAt?: FirestoreDate;
  refundedAt?: FirestoreDate;
}

export interface RestaurantOrderCustomer {
  name?: string;
  email?: string;
  phone?: string;
}

export interface RestaurantOrder {
  id: string;
  restaurantId: string;
  orderNumber: string;
  type: RestaurantOrderType;
  status: RestaurantOrderStatus;
  tableId?: string;
  tableLabel?: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  items: RestaurantOrderItem[];
  subtotal: number;
  source?: "customer_qr" | "staff";
  orderType?: "dine_in" | "pickup";
  locationId?: string;
  customer?: RestaurantOrderCustomer;
  amounts?: OrderAmounts;
  payment?: OrderPayment;
  fulfillmentStatus?: OrderFulfillmentStatus;
  requestId?: string;
  checkoutTokenHash?: string;
  expiresAt?: FirestoreDate;
  submittedAt?: FirestoreDate;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
}

export type ServiceRequestType = "waiter" | "check" | "assistance" | "water";
export type ServiceRequestStatus = "open" | "acknowledged" | "resolved";

export interface ServiceRequest {
  id: string;
  restaurantId: string;
  tableId?: string;
  tableLabel: string;
  requestType: ServiceRequestType;
  status: ServiceRequestStatus;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
}

export interface Promotion {
  id: string;
  restaurantId: string;
  title: string;
  description: string;
  code: string;
  discountLabel: string;
  discountType?: "percentage" | "fixed";
  /** Percentage basis points or fixed minor-currency amount. */
  discountValue?: number;
  minimumSubtotal?: number;
  maximumDiscount?: number;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
}

export interface CustomerProfile {
  id: string;
  restaurantId: string;
  name: string;
  email?: string;
  phone?: string;
  visits: number;
  totalSpend: number;
  lastOrderAt?: FirestoreDate;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  plan: SubscriptionTier;
  currentPlan?: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodStart?: FirestoreDate;
  currentPeriodEnd?: FirestoreDate;
  storageUsedBytes?: number;
  restaurantCount?: number;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
}

export type DelegateAccessStatus = "active" | "revoked";

export interface DelegateAccess {
  id: string;
  restaurantId: string;
  restaurantName: string;
  ownerId: string;
  ownerEmail?: string;
  delegateEmail: string;
  delegateDisplayName?: string;
  delegateUserId?: string;
  permissions: AppPermission[];
  status: DelegateAccessStatus;
  createdAt: FirestoreDate;
  updatedAt?: FirestoreDate;
  acceptedAt?: FirestoreDate;
  revokedAt?: FirestoreDate;
}

export interface PlanPermissions {
  restaurants: number;
  staffUserLimit: number;
  dishLimit: number | null;
  categoryLimit: number | null;
  storageBytes: number | null;
  features: FeatureFlag[];
  photos: boolean;
  qrCode: boolean;
  branding: boolean;
  basicAnalytics: boolean;
  videos: boolean;
  featuredDishes: boolean;
  staffUsers: boolean;
  dailySpecials: boolean;
  seasonalMenus: boolean;
  aiMenuDescriptions: boolean;
  aiTranslations: boolean;
  menuDuplication: boolean;
  prioritySupport: boolean;
  onlineOrdering: boolean;
  operationsWebPayments: boolean;
  cart: boolean;
  tableOrdering: boolean;
  pickupOrders: boolean;
  orderStatus: boolean;
  waiterNotifications: boolean;
  waiterDashboard: boolean;
  kitchenQueue: boolean;
  waiterCallButton: boolean;
  requestCheck: boolean;
  requestAssistance: boolean;
  requestWater: boolean;
  loyalty: boolean;
  promotions: boolean;
  coupons: boolean;
  customerProfiles: boolean;
  advancedAnalytics: boolean;
  revenueAnalytics: boolean;
  multiRestaurant: boolean;
  restaurantSwitcher: boolean;
  clientManagement: boolean;
  sharedMediaLibrary: boolean;
  bulkMenuUpdates: boolean;
  centralizedBilling: boolean;
  whiteLabelReports: boolean;
  hardwareBundle: boolean;
  remoteDeviceManagement: boolean;
  whiteGloveSetup: boolean;
}

export interface DashboardSnapshot {
  restaurant: Restaurant;
  categories: Category[];
  dishes: Dish[];
  analytics: AnalyticsEvent[];
}

export interface Partner {
  id: string;
  companyName: string;
  ownerId: string;
  restaurantIds: string[];
  createdAt: FirestoreDate;
}
