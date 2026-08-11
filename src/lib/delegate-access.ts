import { AppPermission } from "@/types";

export const DELEGATE_PERMISSION_GROUPS = [
  {
    id: "menu",
    label: "Menus & content",
    description: "Categories, dishes, availability, specials, AI copy, and media uploads.",
    permissions: [
      AppPermission.ManageMenu,
      AppPermission.ManageDishes,
      AppPermission.ManageCategories,
      AppPermission.ManageAvailability,
      AppPermission.ManageSpecials,
      AppPermission.UseAI,
      AppPermission.UploadVideos,
    ],
  },
  {
    id: "branding",
    label: "Branding",
    description: "Restaurant profile, public links, logo, cover media, theme, and colors.",
    permissions: [
      AppPermission.ManageRestaurant,
      AppPermission.ManageBranding,
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    description: "Menu views, dish clicks, category activity, and location insights.",
    permissions: [AppPermission.ManageAnalytics],
  },
] as const;

export const DELEGATE_ALLOWED_PERMISSIONS = Array.from(
  new Set(DELEGATE_PERMISSION_GROUPS.flatMap((group) => group.permissions)),
);

const delegateAllowedPermissionSet = new Set<AppPermission>(
  DELEGATE_ALLOWED_PERMISSIONS,
);

export function normalizeDelegateEmail(value: string) {
  return value.trim().toLowerCase();
}

export function filterDelegatePermissions(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value.filter((item): item is AppPermission =>
        delegateAllowedPermissionSet.has(item as AppPermission),
      ),
    ),
  );
}

export function getDelegatePermissionGroupIds(permissions: AppPermission[]) {
  const permissionSet = new Set(permissions);

  return DELEGATE_PERMISSION_GROUPS.filter((group) =>
    group.permissions.some((permission) => permissionSet.has(permission)),
  ).map((group) => group.id);
}

export function getDelegatePermissionGroupLabels(permissions: AppPermission[]) {
  const permissionSet = new Set(permissions);

  return DELEGATE_PERMISSION_GROUPS.filter((group) =>
    group.permissions.some((permission) => permissionSet.has(permission)),
  ).map((group) => group.label);
}
