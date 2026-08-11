import {
  OrderAmounts,
  RestaurantTaxConfig,
} from "@/types";

export type TipSelection =
  | { type: "none"; value?: 0 }
  | { type: "percentage"; value: number }
  | { type: "fixed"; value: number };

export type DiscountRule =
  | {
      type: "percentage";
      /** Percentage in basis points. */
      value: number;
      maximumDiscount?: number;
    }
  | {
      type: "fixed";
      /** Integer amount in the currency's minor unit. */
      value: number;
    };

function requireNonNegativeInteger(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return value;
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "ugx",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

const THREE_DECIMAL_CURRENCIES = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);

export function getCurrencyMinorUnit(currency: string) {
  const normalized = currency.toLowerCase();

  if (ZERO_DECIMAL_CURRENCIES.has(normalized)) {
    return 0;
  }

  if (THREE_DECIMAL_CURRENCIES.has(normalized)) {
    return 3;
  }

  return 2;
}

export function toMinorUnits(value: number | string, currency = "usd") {
  const normalized =
    typeof value === "string" ? value.trim() : value;
  const parsed =
    normalized === "" ? Number.NaN : Number(normalized);

  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error("Price must be a non-negative number.");
  }

  return Math.round(
    (parsed + Number.EPSILON) * 10 ** getCurrencyMinorUnit(currency),
  );
}

export function formatMinorCurrency(
  amount: number,
  currency = "usd",
  locale = "en-US",
) {
  requireNonNegativeInteger(Math.abs(amount), "Amount");

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 10 ** getCurrencyMinorUnit(currency));
}

export function calculateSubtotal(
  items: Array<{ unitPrice: number; quantity: number }>,
) {
  return items.reduce((sum, item) => {
    requireNonNegativeInteger(item.unitPrice, "Unit price");

    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100
    ) {
      throw new Error("Quantity must be an integer between 1 and 100.");
    }

    const lineTotal = requireNonNegativeInteger(
      item.unitPrice * item.quantity,
      "Line total",
    );

    return requireNonNegativeInteger(sum + lineTotal, "Subtotal");
  }, 0);
}

export function calculateDiscount(
  subtotal: number,
  discount?: DiscountRule | null,
) {
  requireNonNegativeInteger(subtotal, "Subtotal");

  if (!discount) {
    return 0;
  }

  requireNonNegativeInteger(discount.value, "Discount value");

  if (discount.type === "fixed") {
    return Math.min(subtotal, discount.value);
  }

  if (discount.value > 10_000) {
    throw new Error("Percentage discount cannot exceed 100%.");
  }

  const calculated = Math.round((subtotal * discount.value) / 10_000);
  const capped =
    discount.maximumDiscount === undefined
      ? calculated
      : Math.min(
          calculated,
          requireNonNegativeInteger(
            discount.maximumDiscount,
            "Maximum discount",
          ),
        );

  return Math.min(subtotal, capped);
}

export function calculateServiceFee(subtotalAfterDiscount: number, rateBps = 0) {
  requireNonNegativeInteger(subtotalAfterDiscount, "Discounted subtotal");
  requireNonNegativeInteger(rateBps, "Service fee rate");

  if (rateBps > 10_000) {
    throw new Error("Service fee rate cannot exceed 100%.");
  }

  return Math.round((subtotalAfterDiscount * rateBps) / 10_000);
}

export function calculateTax({
  taxableAmount,
  config,
}: {
  taxableAmount: number;
  config?: RestaurantTaxConfig | null;
}) {
  requireNonNegativeInteger(taxableAmount, "Taxable amount");

  if (!config?.enabled) {
    return 0;
  }

  const rateBps = requireNonNegativeInteger(config.rateBps, "Tax rate");

  if (rateBps > 10_000) {
    throw new Error("Tax rate cannot exceed 100%.");
  }

  if (config.pricesIncludeTax) {
    return Math.round((taxableAmount * rateBps) / (10_000 + rateBps));
  }

  return Math.round((taxableAmount * rateBps) / 10_000);
}

export function calculateTip({
  subtotalAfterDiscount,
  selection,
  accepted,
}: {
  subtotalAfterDiscount: number;
  selection?: TipSelection | null;
  accepted: boolean;
}) {
  requireNonNegativeInteger(subtotalAfterDiscount, "Discounted subtotal");

  if (!accepted || !selection || selection.type === "none") {
    return 0;
  }

  requireNonNegativeInteger(selection.value, "Tip value");

  if (selection.type === "percentage") {
    if (selection.value > 50) {
      throw new Error("Tip percentage cannot exceed 50%.");
    }

    return Math.round((subtotalAfterDiscount * selection.value) / 100);
  }

  if (selection.value > subtotalAfterDiscount) {
    throw new Error("Fixed tip cannot exceed the discounted subtotal.");
  }

  return selection.value;
}

/**
 * FlavourOS fees are based only on merchandise subtotal after discounts.
 * Tax, restaurant service fees, and tips are deliberately excluded.
 */
export function calculatePlatformFee({
  subtotalAfterDiscount,
  feeBps,
  minimumFeeCents,
}: {
  subtotalAfterDiscount: number;
  feeBps: number;
  minimumFeeCents: number;
}) {
  requireNonNegativeInteger(subtotalAfterDiscount, "Discounted subtotal");
  requireNonNegativeInteger(feeBps, "Platform fee rate");
  requireNonNegativeInteger(minimumFeeCents, "Minimum platform fee");

  if (feeBps > 10_000) {
    throw new Error("Platform fee rate cannot exceed 100%.");
  }

  if (subtotalAfterDiscount === 0) {
    return 0;
  }

  // Stripe requires an application fee to be lower than the charge amount.
  // The final charge can include tax/service fee/tip, but keeping the fee
  // below the merchandise basis is a safe invariant for every configuration.
  const maximumFee = Math.max(0, subtotalAfterDiscount - 1);

  return Math.min(
    maximumFee,
    Math.max(
      minimumFeeCents,
      Math.round((subtotalAfterDiscount * feeBps) / 10_000),
    ),
  );
}

export function calculateOrderAmounts({
  items,
  currency,
  discount,
  tax,
  serviceFeeBps = 0,
  tipSelection,
  acceptTips,
  platformFeeBps,
  minimumPlatformFeeCents,
}: {
  items: Array<{ unitPrice: number; quantity: number }>;
  currency: string;
  discount?: DiscountRule | null;
  tax?: RestaurantTaxConfig | null;
  serviceFeeBps?: number;
  tipSelection?: TipSelection | null;
  acceptTips: boolean;
  platformFeeBps: number;
  minimumPlatformFeeCents: number;
}): OrderAmounts {
  const subtotal = calculateSubtotal(items);
  const discountAmount = calculateDiscount(subtotal, discount);
  const subtotalAfterDiscount = subtotal - discountAmount;
  const serviceFee = calculateServiceFee(
    subtotalAfterDiscount,
    serviceFeeBps,
  );
  const taxableAmount = subtotalAfterDiscount + serviceFee;
  const taxAmount = calculateTax({ taxableAmount, config: tax });
  const tip = calculateTip({
    subtotalAfterDiscount,
    selection: tipSelection,
    accepted: acceptTips,
  });
  const platformFee = calculatePlatformFee({
    subtotalAfterDiscount,
    feeBps: platformFeeBps,
    minimumFeeCents: minimumPlatformFeeCents,
  });
  const addedTax = tax?.enabled && tax.pricesIncludeTax ? 0 : taxAmount;
  const total =
    subtotalAfterDiscount + serviceFee + addedTax + tip;

  requireNonNegativeInteger(total, "Total");

  return {
    currency: currency.toLowerCase(),
    subtotal,
    tax: taxAmount,
    serviceFee,
    discount: discountAmount,
    tip,
    platformFee,
    total,
  };
}
