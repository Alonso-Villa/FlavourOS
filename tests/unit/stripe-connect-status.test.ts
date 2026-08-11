import {
  assertStripeAccountOwnership,
  normalizeStripeConnectAccount,
  normalizeStripeConnectStatus,
} from "@/lib/stripe/connect";
import type Stripe from "stripe";
import { describe, expect, it } from "vitest";

function account(
  values: Partial<Stripe.Account> = {},
): Stripe.Account {
  return {
    id: "acct_test",
    object: "account",
    business_profile: null,
    business_type: null,
    capabilities: undefined,
    charges_enabled: false,
    controller: undefined,
    country: "US",
    created: 0,
    default_currency: "usd",
    details_submitted: false,
    email: null,
    external_accounts: {
      object: "list",
      data: [],
      has_more: false,
      url: "",
    },
    future_requirements: undefined,
    metadata: {},
    payouts_enabled: false,
    requirements: {
      alternatives: [],
      current_deadline: null,
      currently_due: [],
      disabled_reason: null,
      errors: [],
      eventually_due: [],
      past_due: [],
      pending_verification: [],
    },
    settings: undefined,
    tos_acceptance: undefined,
    type: "express",
    ...values,
  } as Stripe.Account;
}

describe("Stripe Connect status normalization", () => {
  it("recognizes a fully active account", () => {
    expect(
      normalizeStripeConnectStatus(
        account({ charges_enabled: true, payouts_enabled: true }),
      ),
    ).toBe("active");
  });

  it("prioritizes disabled and restricted requirements", () => {
    expect(
      normalizeStripeConnectStatus(
        account({
          requirements: {
            ...account().requirements,
            disabled_reason: "rejected.fraud",
          } as Stripe.Account.Requirements,
        }),
      ),
    ).toBe("disabled");
    expect(
      normalizeStripeConnectStatus(
        account({
          requirements: {
            ...account().requirements,
            past_due: ["business_profile.url"],
          } as Stripe.Account.Requirements,
        }),
      ),
    ).toBe("restricted");
  });

  it("distinguishes required information, verification, and onboarding", () => {
    expect(
      normalizeStripeConnectStatus(
        account({
          requirements: {
            ...account().requirements,
            currently_due: ["representative.first_name"],
          } as Stripe.Account.Requirements,
        }),
      ),
    ).toBe("requirements_due");
    expect(
      normalizeStripeConnectStatus(account({ details_submitted: true })),
    ).toBe("pending_verification");
    expect(normalizeStripeConnectStatus(account())).toBe(
      "onboarding_started",
    );
  });

  it("deduplicates and trims Stripe requirement fields", () => {
    const normalized = normalizeStripeConnectAccount(
      account({
        requirements: {
          ...account().requirements,
          currently_due: [
            " representative.first_name ",
            "representative.first_name",
            "",
          ],
          eventually_due: ["company.tax_id", "company.tax_id"],
        } as Stripe.Account.Requirements,
      }),
    );

    expect(normalized.currentlyDue).toEqual([
      "representative.first_name",
    ]);
    expect(normalized.eventuallyDue).toEqual(["company.tax_id"]);
  });

  it("never re-enables the restaurant payment switch just because charges become available", () => {
    const normalized = normalizeStripeConnectAccount(
      account({
        charges_enabled: true,
        payouts_enabled: true,
      }),
      { paymentsEnabled: false, acceptTips: true },
    );

    expect(normalized.status).toBe("active");
    expect(normalized.paymentsEnabled).toBe(false);
    expect(normalized.acceptTips).toBe(true);
  });

  it("accepts only accounts carrying both restaurant and platform ownership metadata", () => {
    expect(() =>
      assertStripeAccountOwnership(
        account({
          metadata: {
            restaurantId: "restaurant_1",
            platform: "flavouros",
          },
        }),
        "restaurant_1",
      ),
    ).not.toThrow();
    expect(() =>
      assertStripeAccountOwnership(
        account({
          metadata: {
            restaurantId: "restaurant_2",
            platform: "flavouros",
          },
        }),
        "restaurant_1",
      ),
    ).toThrow(
      "The connected Stripe account does not belong to this restaurant.",
    );
    expect(() =>
      assertStripeAccountOwnership(
        account({
          metadata: {
            restaurantId: "restaurant_1",
            platform: "another_platform",
          },
        }),
        "restaurant_1",
      ),
    ).toThrow(
      "The connected Stripe account does not belong to this restaurant.",
    );
  });
});
