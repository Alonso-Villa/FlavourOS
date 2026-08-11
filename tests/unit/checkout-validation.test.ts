import { tableCheckoutSchema } from "@/lib/validation/checkout";
import { describe, expect, it } from "vitest";

const validCheckout = {
  tableId: "table_1",
  cart: [
    {
      dishId: "dish_1",
      quantity: 2,
      modifierOptionIds: [],
    },
  ],
  customer: {
    name: "Guest",
    email: "guest@example.test",
    phone: "+1 555 0100",
  },
  tipSelection: {
    type: "percentage" as const,
    value: 20,
  },
  promotionCode: "SUMMER",
  requestId: "12345678-1234-4123-8123-123456789abc",
};

describe("public paid-checkout validation", () => {
  it("accepts and trims a valid checkout request", () => {
    const parsed = tableCheckoutSchema.parse({
      ...validCheckout,
      tableId: " table_1 ",
      customer: {
        ...validCheckout.customer,
        name: " Guest ",
      },
      promotionCode: " SUMMER ",
    });

    expect(parsed.tableId).toBe("table_1");
    expect(parsed.customer.name).toBe("Guest");
    expect(parsed.promotionCode).toBe("SUMMER");
  });

  it("strips every browser-supplied authoritative amount and account identifier", () => {
    const parsed = tableCheckoutSchema.parse({
      ...validCheckout,
      restaurantId: "restaurant_attacker",
      connectedAccountId: "acct_attacker",
      subtotal: 1,
      discount: 999_999,
      tax: 0,
      serviceFee: 0,
      platformFee: 0,
      total: 1,
      cart: [
        {
          ...validCheckout.cart[0],
          price: 1,
          unitPrice: 1,
          lineTotal: 1,
          modifierPrice: -999,
        },
      ],
    });

    expect(parsed).not.toHaveProperty("restaurantId");
    expect(parsed).not.toHaveProperty("connectedAccountId");
    expect(parsed).not.toHaveProperty("subtotal");
    expect(parsed).not.toHaveProperty("discount");
    expect(parsed).not.toHaveProperty("tax");
    expect(parsed).not.toHaveProperty("serviceFee");
    expect(parsed).not.toHaveProperty("platformFee");
    expect(parsed).not.toHaveProperty("total");
    expect(parsed.cart).toEqual([
      {
        dishId: "dish_1",
        quantity: 2,
        modifierOptionIds: [],
      },
    ]);
  });

  it.each([
    ["empty cart", { ...validCheckout, cart: [] }],
    [
      "zero quantity",
      {
        ...validCheckout,
        cart: [{ ...validCheckout.cart[0], quantity: 0 }],
      },
    ],
    [
      "fractional quantity",
      {
        ...validCheckout,
        cart: [{ ...validCheckout.cart[0], quantity: 1.5 }],
      },
    ],
    [
      "malformed email",
      {
        ...validCheckout,
        customer: { ...validCheckout.customer, email: "not-an-email" },
      },
    ],
    [
      "short request ID",
      {
        ...validCheckout,
        requestId: "too-short",
      },
    ],
    [
      "excessive tip",
      {
        ...validCheckout,
        tipSelection: { type: "percentage", value: 51 },
      },
    ],
  ])("rejects %s", (_label, checkout) => {
    expect(tableCheckoutSchema.safeParse(checkout).success).toBe(false);
  });

  it("defaults absent customer, modifiers, and tip fields safely", () => {
    const parsed = tableCheckoutSchema.parse({
      tableId: "table_1",
      cart: [{ dishId: "dish_1", quantity: 1 }],
      requestId: validCheckout.requestId,
    });

    expect(parsed.customer).toEqual({
      name: undefined,
      phone: undefined,
      email: undefined,
    });
    expect(parsed.cart[0].modifierOptionIds).toEqual([]);
    expect(parsed.tipSelection).toBeUndefined();
  });
});
