import {
  createCheckoutRequestDigest,
  createDeterministicWebOrderId,
  createTableOrderIdempotencyKey,
  sameAuthoritativeOrderSnapshot,
} from "@/lib/orders/checkout-identity";
import { describe, expect, it } from "vitest";

const baseCheckout = {
  tableId: "table_12",
  cart: [
    { dishId: "dish_b", quantity: 1, modifierOptionIds: [] },
    { dishId: "dish_a", quantity: 2, modifierOptionIds: [] },
  ],
  customer: {
    name: "A Guest",
    email: "guest@example.test",
    phone: "",
  },
  tipSelection: { type: "percentage" as const, value: 20 },
  promotionCode: "summer",
};

describe("paid checkout identity", () => {
  it("derives a stable order document and Stripe idempotency key", () => {
    const firstId = createDeterministicWebOrderId(
      "restaurant_1",
      "request_1",
    );
    const retryId = createDeterministicWebOrderId(
      "restaurant_1",
      "request_1",
    );

    expect(firstId).toBe(retryId);
    expect(firstId).toMatch(/^web_[a-f0-9]{40}$/);
    expect(
      createTableOrderIdempotencyKey("restaurant_1", "request_1"),
    ).toBe("table-order:restaurant_1:request_1");
  });

  it("namespaces duplicate request IDs by restaurant", () => {
    expect(
      createDeterministicWebOrderId("restaurant_1", "request_1"),
    ).not.toBe(
      createDeterministicWebOrderId("restaurant_2", "request_1"),
    );
    expect(
      createTableOrderIdempotencyKey("restaurant_1", "request_1"),
    ).not.toBe(
      createTableOrderIdempotencyKey("restaurant_2", "request_1"),
    );
  });

  it("treats reordered cart items and promotion casing as the same retry", () => {
    const first = createCheckoutRequestDigest(baseCheckout);
    const reordered = createCheckoutRequestDigest({
      ...baseCheckout,
      cart: [...baseCheckout.cart].reverse(),
      promotionCode: "SUMMER",
    });

    expect(reordered).toBe(first);
  });

  it.each([
    ["table", { ...baseCheckout, tableId: "table_13" }],
    [
      "quantity",
      {
        ...baseCheckout,
        cart: [
          { dishId: "dish_b", quantity: 1, modifierOptionIds: [] },
          { dishId: "dish_a", quantity: 3, modifierOptionIds: [] },
        ],
      },
    ],
    [
      "customer",
      {
        ...baseCheckout,
        customer: { ...baseCheckout.customer, email: "other@example.test" },
      },
    ],
    [
      "tip",
      {
        ...baseCheckout,
        tipSelection: { type: "percentage" as const, value: 15 },
      },
    ],
    ["promotion", { ...baseCheckout, promotionCode: "OTHER" }],
  ])("rejects request-id reuse after changing %s data", (_label, changed) => {
    expect(createCheckoutRequestDigest(changed)).not.toBe(
      createCheckoutRequestDigest(baseCheckout),
    );
  });

  it("normalizes an omitted tip to the explicit no-tip selection", () => {
    const withoutTip = createCheckoutRequestDigest({
      ...baseCheckout,
      tipSelection: undefined,
    });
    const explicitNoTip = createCheckoutRequestDigest({
      ...baseCheckout,
      tipSelection: { type: "none" },
    });

    expect(withoutTip).toBe(explicitNoTip);
  });

  it("reuses a draft only when its authoritative price snapshot is unchanged", () => {
    const amounts = {
      currency: "usd",
      subtotal: 2_500,
      discount: 250,
      serviceFee: 113,
      tax: 165,
      tip: 450,
      platformFee: 11,
      total: 2_978,
    };
    const items = [
      {
        dishId: "dish_a",
        name: "Dish A",
        quantity: 2,
        price: 10,
        unitPrice: 1_000,
        lineTotal: 2_000,
      },
      {
        dishId: "dish_b",
        name: "Dish B",
        quantity: 1,
        price: 5,
        unitPrice: 500,
        lineTotal: 500,
      },
    ];

    expect(
      sameAuthoritativeOrderSnapshot({
        existingAmounts: { ...amounts },
        currentAmounts: amounts,
        existingItems: [...items].reverse(),
        currentItems: items,
      }),
    ).toBe(true);
  });

  it.each([
    [
      "dish price",
      {
        existingAmounts: {
          currency: "usd",
          subtotal: 1_000,
          discount: 0,
          serviceFee: 0,
          tax: 0,
          tip: 0,
          platformFee: 5,
          total: 1_000,
        },
        existingItems: [
          {
            dishId: "dish_a",
            quantity: 1,
            unitPrice: 900,
            lineTotal: 900,
          },
        ],
      },
    ],
    [
      "total",
      {
        existingAmounts: {
          currency: "usd",
          subtotal: 1_000,
          discount: 0,
          serviceFee: 0,
          tax: 0,
          tip: 0,
          platformFee: 5,
          total: 999,
        },
        existingItems: [
          {
            dishId: "dish_a",
            quantity: 1,
            unitPrice: 1_000,
            lineTotal: 1_000,
          },
        ],
      },
    ],
    [
      "platform fee",
      {
        existingAmounts: {
          currency: "usd",
          subtotal: 1_000,
          discount: 0,
          serviceFee: 0,
          tax: 0,
          tip: 0,
          platformFee: 4,
          total: 1_000,
        },
        existingItems: [
          {
            dishId: "dish_a",
            quantity: 1,
            unitPrice: 1_000,
            lineTotal: 1_000,
          },
        ],
      },
    ],
  ])("rejects draft reuse after a server-side %s change", (_label, stored) => {
    expect(
      sameAuthoritativeOrderSnapshot({
        ...stored,
        currentAmounts: {
          currency: "usd",
          subtotal: 1_000,
          discount: 0,
          serviceFee: 0,
          tax: 0,
          tip: 0,
          platformFee: 5,
          total: 1_000,
        },
        currentItems: [
          {
            dishId: "dish_a",
            name: "Dish A",
            quantity: 1,
            price: 10,
            unitPrice: 1_000,
            lineTotal: 1_000,
          },
        ],
      }),
    ).toBe(false);
  });

  it("rejects malformed persisted snapshots rather than trusting them", () => {
    expect(
      sameAuthoritativeOrderSnapshot({
        existingAmounts: null,
        currentAmounts: {
          currency: "usd",
          subtotal: 1_000,
          discount: 0,
          serviceFee: 0,
          tax: 0,
          tip: 0,
          platformFee: 5,
          total: 1_000,
        },
        existingItems: "not-an-array",
        currentItems: [],
      }),
    ).toBe(false);
  });
});
