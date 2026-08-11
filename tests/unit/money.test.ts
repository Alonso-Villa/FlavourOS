import {
  calculateDiscount,
  calculateOrderAmounts,
  calculatePlatformFee,
  calculateServiceFee,
  calculateSubtotal,
  calculateTax,
  calculateTip,
  formatMinorCurrency,
  getCurrencyMinorUnit,
  toMinorUnits,
} from "@/lib/orders/money";
import { describe, expect, it } from "vitest";

describe("currency minor units", () => {
  it("recognizes zero-, two-, and three-decimal currencies", () => {
    expect(getCurrencyMinorUnit("JPY")).toBe(0);
    expect(getCurrencyMinorUnit("usd")).toBe(2);
    expect(getCurrencyMinorUnit("KWD")).toBe(3);
  });

  it("converts major-unit menu prices to currency minor units", () => {
    expect(toMinorUnits("10.25", "usd")).toBe(1025);
    expect(toMinorUnits(1500, "jpy")).toBe(1500);
    expect(toMinorUnits("1.234", "kwd")).toBe(1234);
    expect(toMinorUnits("1.005", "usd")).toBe(101);
  });

  it.each(["", "ten", "10usd", "-1"])(
    "rejects an invalid price string (%s)",
    (price) => {
      expect(() => toMinorUnits(price)).toThrow(
        "Price must be a non-negative number.",
      );
    },
  );

  it("formats integer minor units without losing currency precision", () => {
    expect(formatMinorCurrency(1_234, "usd", "en-US")).toBe("$12.34");
    expect(formatMinorCurrency(1_234, "jpy", "en-US")).toBe("¥1,234");
    expect(formatMinorCurrency(1_234, "kwd", "en-US")).toContain("1.234");
  });
});

describe("subtotal and discounts", () => {
  it("calculates a subtotal from integer minor-unit item prices", () => {
    expect(
      calculateSubtotal([
        { unitPrice: 1000, quantity: 2 },
        { unitPrice: 500, quantity: 1 },
      ]),
    ).toBe(2500);
  });

  it.each([0, 101, 1.5])(
    "rejects an invalid item quantity (%s)",
    (quantity) => {
      expect(() =>
        calculateSubtotal([{ unitPrice: 1000, quantity }]),
      ).toThrow(
        "Quantity must be an integer between 1 and 100.",
      );
    },
  );

  it("rejects non-integer prices and unsafe line totals", () => {
    expect(() =>
      calculateSubtotal([{ unitPrice: 10.5, quantity: 1 }]),
    ).toThrow("Unit price must be a non-negative integer.");
    expect(() =>
      calculateSubtotal([
        { unitPrice: Number.MAX_SAFE_INTEGER, quantity: 2 },
      ]),
    ).toThrow("Line total must be a non-negative integer.");
  });

  it("caps fixed discounts at the subtotal", () => {
    expect(
      calculateDiscount(1_000, { type: "fixed", value: 1_500 }),
    ).toBe(1_000);
  });

  it("rounds percentage discounts and honors a maximum", () => {
    expect(
      calculateDiscount(1_001, {
        type: "percentage",
        value: 3_333,
      }),
    ).toBe(334);
    expect(
      calculateDiscount(1_001, {
        type: "percentage",
        value: 5_000,
        maximumDiscount: 300,
      }),
    ).toBe(300);
  });

  it("rejects a percentage discount above 100%", () => {
    expect(() =>
      calculateDiscount(1_000, {
        type: "percentage",
        value: 10_001,
      }),
    ).toThrow("Percentage discount cannot exceed 100%.");
  });
});

describe("taxes, service fees, and tips", () => {
  it("calculates exclusive and tax-inclusive restaurant tax", () => {
    expect(
      calculateTax({
        taxableAmount: 10_000,
        config: {
          enabled: true,
          rateBps: 700,
          label: "Sales tax",
          pricesIncludeTax: false,
        },
      }),
    ).toBe(700);
    expect(
      calculateTax({
        taxableAmount: 10_700,
        config: {
          enabled: true,
          rateBps: 700,
          label: "VAT",
          pricesIncludeTax: true,
        },
      }),
    ).toBe(700);
  });

  it("does not calculate tax when the restaurant has disabled it", () => {
    expect(
      calculateTax({
        taxableAmount: 10_000,
        config: {
          enabled: false,
          rateBps: 700,
          label: "Tax",
          pricesIncludeTax: false,
        },
      }),
    ).toBe(0);
  });

  it("rounds service fees in integer minor units", () => {
    expect(calculateServiceFee(1_001, 333)).toBe(33);
  });

  it.each([
    ["tax", () =>
      calculateTax({
        taxableAmount: 1_000,
        config: {
          enabled: true,
          rateBps: 10_001,
          label: "Tax",
          pricesIncludeTax: false,
        },
      })],
    ["service fee", () => calculateServiceFee(1_000, 10_001)],
  ])("rejects a %s rate above 100%%", (_label, calculate) => {
    expect(calculate).toThrow();
  });

  it("calculates percentage and fixed tips from discounted merchandise", () => {
    expect(
      calculateTip({
        subtotalAfterDiscount: 999,
        selection: { type: "percentage", value: 15 },
        accepted: true,
      }),
    ).toBe(150);
    expect(
      calculateTip({
        subtotalAfterDiscount: 999,
        selection: { type: "fixed", value: 250 },
        accepted: true,
      }),
    ).toBe(250);
  });

  it("ignores tip input when tipping is disabled", () => {
    expect(
      calculateTip({
        subtotalAfterDiscount: 1_000,
        selection: { type: "percentage", value: 20 },
        accepted: false,
      }),
    ).toBe(0);
  });

  it("rejects excessive percentage and fixed tips", () => {
    expect(() =>
      calculateTip({
        subtotalAfterDiscount: 1_000,
        selection: { type: "percentage", value: 51 },
        accepted: true,
      }),
    ).toThrow("Tip percentage cannot exceed 50%.");
    expect(() =>
      calculateTip({
        subtotalAfterDiscount: 1_000,
        selection: { type: "fixed", value: 1_001 },
        accepted: true,
      }),
    ).toThrow("Fixed tip cannot exceed the discounted subtotal.");
  });
});

describe("platform and order totals", () => {
  it("calculates authoritative totals without charging a platform fee on tips", () => {
    const amounts = calculateOrderAmounts({
      items: [
        { unitPrice: 1000, quantity: 2 },
        { unitPrice: 500, quantity: 1 },
      ],
      currency: "USD",
      discount: { type: "percentage", value: 1000 },
      serviceFeeBps: 500,
      tax: {
        enabled: true,
        rateBps: 700,
        label: "Sales tax",
        pricesIncludeTax: false,
      },
      tipSelection: { type: "percentage", value: 20 },
      acceptTips: true,
      platformFeeBps: 50,
      minimumPlatformFeeCents: 0,
    });

    expect(amounts).toEqual({
      currency: "usd",
      subtotal: 2500,
      discount: 250,
      serviceFee: 113,
      tax: 165,
      tip: 450,
      platformFee: 11,
      total: 2978,
    });
    expect(
      calculatePlatformFee({
        subtotalAfterDiscount: 2250,
        feeBps: 50,
        minimumFeeCents: 0,
      }),
    ).toBe(amounts.platformFee);
  });

  it("keeps the platform fee unchanged when only the tip changes", () => {
    const withoutTip = calculateOrderAmounts({
      items: [{ unitPrice: 2_000, quantity: 1 }],
      currency: "usd",
      tipSelection: { type: "none" },
      acceptTips: true,
      platformFeeBps: 100,
      minimumPlatformFeeCents: 0,
    });
    const withTip = calculateOrderAmounts({
      items: [{ unitPrice: 2_000, quantity: 1 }],
      currency: "usd",
      tipSelection: { type: "percentage", value: 20 },
      acceptTips: true,
      platformFeeBps: 100,
      minimumPlatformFeeCents: 0,
    });

    expect(withoutTip.platformFee).toBe(20);
    expect(withTip.platformFee).toBe(withoutTip.platformFee);
    expect(withTip.total - withoutTip.total).toBe(400);
  });

  it("caps a minimum or 100% platform fee below the merchandise basis", () => {
    expect(
      calculatePlatformFee({
        subtotalAfterDiscount: 25,
        feeBps: 0,
        minimumFeeCents: 50,
      }),
    ).toBe(24);
    expect(
      calculatePlatformFee({
        subtotalAfterDiscount: 25,
        feeBps: 10_000,
        minimumFeeCents: 0,
      }),
    ).toBe(24);
    expect(
      calculatePlatformFee({
        subtotalAfterDiscount: 1,
        feeBps: 10_000,
        minimumFeeCents: 1,
      }),
    ).toBe(0);
  });

  it("extracts included tax without adding it to the customer total twice", () => {
    const amounts = calculateOrderAmounts({
      items: [{ unitPrice: 10_000, quantity: 1 }],
      currency: "usd",
      tax: {
        enabled: true,
        rateBps: 500,
        label: "VAT",
        pricesIncludeTax: true,
      },
      serviceFeeBps: 500,
      acceptTips: false,
      platformFeeBps: 0,
      minimumPlatformFeeCents: 0,
    });

    expect(amounts.tax).toBe(500);
    expect(amounts.serviceFee).toBe(500);
    expect(amounts.total).toBe(10_500);
  });

  it("returns a zero total and fee after a full merchandise discount", () => {
    expect(
      calculateOrderAmounts({
        items: [{ unitPrice: 1_000, quantity: 1 }],
        currency: "USD",
        discount: { type: "percentage", value: 10_000 },
        tax: {
          enabled: true,
          rateBps: 700,
          label: "Tax",
          pricesIncludeTax: false,
        },
        serviceFeeBps: 500,
        tipSelection: { type: "none" },
        acceptTips: true,
        platformFeeBps: 50,
        minimumPlatformFeeCents: 30,
      }),
    ).toEqual({
      currency: "usd",
      subtotal: 1_000,
      discount: 1_000,
      serviceFee: 0,
      tax: 0,
      tip: 0,
      platformFee: 0,
      total: 0,
    });
  });
});
