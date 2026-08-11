import { AppPermission } from "@/types";

export function canIssueRestaurantRefund({
  isOwner,
  isSuperAdmin,
  isAuthorizedPartner,
  profileCanManageBilling,
  delegatePermissions,
}: {
  isOwner: boolean;
  isSuperAdmin: boolean;
  isAuthorizedPartner: boolean;
  profileCanManageBilling: boolean;
  delegatePermissions?: AppPermission[] | null;
}) {
  return (
    isOwner ||
    isSuperAdmin ||
    (isAuthorizedPartner && profileCanManageBilling) ||
    Boolean(delegatePermissions?.includes(AppPermission.ManageBilling))
  );
}

export function getRefundPaymentReconciliation({
  amountCaptured,
  amountRefunded,
}: {
  amountCaptured: number;
  amountRefunded: number;
}) {
  if (
    !Number.isSafeInteger(amountCaptured) ||
    amountCaptured <= 0 ||
    !Number.isSafeInteger(amountRefunded) ||
    amountRefunded <= 0
  ) {
    return null;
  }

  const reconciledAmount = Math.min(amountRefunded, amountCaptured);
  const fullyRefunded = reconciledAmount >= amountCaptured;

  return {
    amountRefunded: reconciledAmount,
    fullyRefunded,
    status: fullyRefunded
      ? ("refunded" as const)
      : ("partially_refunded" as const),
  };
}
