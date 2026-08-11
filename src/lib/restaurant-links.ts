import type { RestaurantLink, RestaurantSocialLinks } from "@/types";

type RestaurantLinkInput = Partial<RestaurantLink>;

type RestaurantSocialLinksInput = Partial<Omit<RestaurantSocialLinks, "custom">> & {
  custom?: RestaurantLinkInput[] | null;
};

export const emptyRestaurantSocialLinks: RestaurantSocialLinks = {
  instagram: "",
  facebook: "",
  linkedin: "",
  custom: [],
};

export function normalizeExternalUrl(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return "";
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^\/\//.test(trimmed)
      ? `https:${trimmed}`
      : /^[a-z][a-z\d+.-]*:/i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;

  try {
    const url = new URL(withProtocol);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "";
    }

    if (!url.hostname.includes(".") && url.hostname !== "localhost") {
      return "";
    }

    return url.toString();
  } catch {
    return "";
  }
}

export function isHttpUrl(value: string) {
  return Boolean(normalizeExternalUrl(value));
}

export function normalizeRestaurantLinks(
  links: RestaurantLinkInput[] | null | undefined,
  prefix: string,
) {
  return (links || []).map((link, index) => ({
    id: typeof link.id === "string" && link.id.trim() ? link.id : `${prefix}_${index}`,
    label: typeof link.label === "string" ? link.label.trim() : "",
    url: typeof link.url === "string" ? normalizeExternalUrl(link.url) : "",
  }));
}

export function sanitizeRestaurantLinks(
  links: RestaurantLinkInput[] | null | undefined,
  prefix: string,
  maxLinks = 8,
): RestaurantLink[] {
  return normalizeRestaurantLinks(links, prefix)
    .filter((link) => link.label && isHttpUrl(link.url))
    .slice(0, maxLinks);
}

export function getRestaurantSocialLinks(
  socialLinks: RestaurantSocialLinksInput | null | undefined,
): RestaurantSocialLinks {
  return {
    instagram:
      typeof socialLinks?.instagram === "string" ? socialLinks.instagram.trim() : "",
    facebook:
      typeof socialLinks?.facebook === "string" ? socialLinks.facebook.trim() : "",
    linkedin:
      typeof socialLinks?.linkedin === "string" ? socialLinks.linkedin.trim() : "",
    custom: normalizeRestaurantLinks(socialLinks?.custom, "social_custom"),
  };
}

export function sanitizeRestaurantSocialLinks(
  socialLinks: RestaurantSocialLinksInput | null | undefined,
): RestaurantSocialLinks {
  const normalized = getRestaurantSocialLinks(socialLinks);

  return {
    instagram: normalizeExternalUrl(normalized.instagram),
    facebook: normalizeExternalUrl(normalized.facebook),
    linkedin: normalizeExternalUrl(normalized.linkedin),
    custom: sanitizeRestaurantLinks(normalized.custom, "social_custom"),
  };
}
