import {
  canIssueRestaurantRefund,
  getRefundPaymentReconciliation,
} from "@/lib/stripe/refund-invariants";
import { AppPermission } from "@/types";
import { describe, expect, it } from "vitest";

describe("refund authorization", () => {
  it("allows owners, super-admins, authorized billing partners, and billing delegates", () => {
    expect(
      canIssueRestaurantRefund({
        isOwner: true,
        isSuperAdmin: false,
        isAuthorizedPartner: false,
        profileCanManageBilling: false,
      }),
    ).toBe(true);
    expect(
      canIssueRestaurantRefund({
        isOwner: false,
        isSuperAdmin: true,
        isAuthorizedPartner: false,
        profileCanManageBilling: false,
      }),
    ).toBe(true);
    expect(
      canIssueRestaurantRefund({
        isOwner: false,
        isSuperAdmin: false,
        isAuthorizedPartner: true,
        profileCanManageBilling: true,
      }),
    ).toBe(true);
    expect(
      canIssueRestaurantRefund({
        isOwner: false,
        isSuperAdmin: false,
        isAuthorizedPartner: false,
        profileCanManageBilling: false,
        delegatePermissions: [AppPermission.ManageBilling],
      }),
    ).toBe(true);
  });

  it("does not let ManageOrders-only staff issue real-money refunds", () => {
    expect(
      canIssueRestaurantRefund({
        isOwner: false,
        isSuperAdmin: false,
        isAuthorizedPartner: false,
        profileCanManageBilling: false,
        delegatePermissions: [AppPermission.ManageOrders],
      }),
    ).toBe(false);
  });
});

describe("refund payment reconciliation", () => {
  it("does not change order payment state when Stripe reports zero refunded", () => {
    expect(
      getRefundPaymentReconciliation({
        amountCaptured: 2_500,
        amountRefunded: 0,
      }),
    ).toBeNull();
  });

  it("distinguishes partial and full successful refunds", () => {
    expect(
      getRefundPaymentReconciliation({
        amountCaptured: 2_500,
        amountRefunded: 500,
      }),
    ).toEqual({
      amountRefunded: 500,
      fullyRefunded: false,
      status: "partially_refunded",
    });
    expect(
      getRefundPaymentReconciliation({
        amountCaptured: 2_500,
        amountRefunded: 2_500,
      }),
    ).toEqual({
      amountRefunded: 2_500,
      fullyRefunded: true,
      status: "refunded",
    });
  });
});
