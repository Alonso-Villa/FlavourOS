export const siteConfig = {
  name: "FlavourOS",
  title: "FlavourOS | Premium Digital Menu SaaS",
  description:
    "Create premium restaurant menus, manage dishes, customize branding, generate QR codes, and run subscription billing from one restaurant operating system.",
  keywords: [
    "digital menu software",
    "restaurant menu SaaS",
    "QR code menu",
    "restaurant operating system",
    "restaurant branding",
    "menu analytics",
    "Stripe restaurant subscriptions",
  ],
  ogImage: {
    path: "/og-image.png",
    width: 1254,
    height: 879,
    alt: "FlavourOS digital menu platform preview",
  },
};

export function getSiteUrl() {
  const value =
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://flavouros.com";

  return value.startsWith("http") ? value : `https://${value}`;
}

export function siteUrl(path = "/") {
  return new URL(path, getSiteUrl()).toString();
}
