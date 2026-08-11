"use client";

import { ExternalLink, Search } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { getMenuFontStack } from "@/lib/menu-branding";
import { getMenuThemeStyle, getRestaurantTheme } from "@/lib/menu-theme";
import {
  sanitizeRestaurantLinks,
  sanitizeRestaurantSocialLinks,
} from "@/lib/restaurant-links";
import { cn } from "@/lib/utils";
import type { Restaurant } from "@/types";
import { SocialLinkIcon, type SocialLinkKind } from "./social-link-icon";

type MenuHeroPreviewProps = {
  restaurant: Restaurant;
  className?: string;
  compact?: boolean;
  showMenuStub?: boolean;
};

function isPlayableVideo(url?: string) {
  if (!url) {
    return false;
  }

  if (url.startsWith("blob:")) {
    return true;
  }

  try {
    const parsed = new URL(url);
    return /\.(mp4|webm|ogg|mov)$/i.test(parsed.pathname);
  } catch {
    return /\.(mp4|webm|ogg|mov)(\?|$)/i.test(url);
  }
}

function PreviewLogo({
  restaurant,
  compact,
}: {
  restaurant: Restaurant;
  compact: boolean;
}) {
  if (!restaurant.logo) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex w-fit max-w-full items-center justify-center",
        compact ? "mb-4 max-h-16 max-w-44" : "mb-6 max-h-24 max-w-60",
      )}
    >
      <img
        alt={`${restaurant.name} logo`}
        className={cn(
          "h-auto w-auto object-contain",
          compact ? "max-h-16 max-w-44" : "max-h-24 max-w-60",
        )}
        src={restaurant.logo}
      />
    </span>
  );
}

export function MenuHeroPreview({
  restaurant,
  className,
  compact = false,
  showMenuStub = true,
}: MenuHeroPreviewProps) {
  const { locale } = useLocale();
  const theme = getRestaurantTheme(restaurant);
  const isMinimal = restaurant.menuStyle === "minimal";
  const isImmersive = restaurant.menuStyle === "immersive";
  const socialLinks = sanitizeRestaurantSocialLinks(restaurant.socialLinks);
  const actionLinks = sanitizeRestaurantLinks(restaurant.actionLinks, "preview_action");
  const coverVideo = isPlayableVideo(restaurant.coverVideo)
    ? restaurant.coverVideo
    : "";
  const socialActions = [
    {
      id: "instagram",
      label: "Instagram",
      url: socialLinks.instagram,
      kind: "instagram" as SocialLinkKind,
    },
    {
      id: "facebook",
      label: "Facebook",
      url: socialLinks.facebook,
      kind: "facebook" as SocialLinkKind,
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      url: socialLinks.linkedin,
      kind: "linkedin" as SocialLinkKind,
    },
    ...socialLinks.custom.map((link) => ({
      ...link,
      kind: "custom" as SocialLinkKind,
    })),
  ].filter((link) => link.url);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-brand-charcoal/10 bg-[var(--menu-background)] shadow-sm",
        className,
      )}
      style={{
        ...getMenuThemeStyle(theme, getMenuFontStack(restaurant.fontFamily)),
        color: "var(--menu-title)",
      }}
    >
      <div
        className={cn(
          "relative overflow-hidden text-white",
          compact
            ? "min-h-[26rem]"
            : isMinimal
              ? "min-h-[28rem]"
              : isImmersive
                ? "min-h-[36rem]"
                : "min-h-[31rem]",
        )}
      >
        {coverVideo ? (
          <video
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            loop
            muted
            playsInline
            poster={restaurant.coverImage}
            src={coverVideo}
          />
        ) : restaurant.coverImage ? (
          <img
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            src={restaurant.coverImage}
          />
        ) : (
          <div className="absolute inset-0 bg-[var(--brand-secondary)]" />
        )}
        <div
          className={cn(
            "absolute inset-0",
            isMinimal
              ? "bg-[linear-gradient(180deg,rgba(0,0,0,0.12)_0%,rgba(0,0,0,0.7)_100%)]"
              : isImmersive
                ? "bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.25)_52%,rgba(0,0,0,0.82)_100%)]"
                : "bg-[linear-gradient(180deg,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.42)_62%,rgba(0,0,0,0.76)_100%)]",
          )}
        />
        <div
          className={cn(
            "relative z-10 flex min-h-[inherit] flex-col justify-end",
            compact ? "p-5" : "p-8",
          )}
        >
          <PreviewLogo restaurant={restaurant} compact={compact} />
          <p className="mb-3 text-xs font-bold uppercase text-white/70">
            {locale === "es" ? "Menú digital" : "Digital menu"}
          </p>
          <h2
            className={cn(
              "max-w-4xl font-bold leading-[0.95]",
              compact
                ? "text-4xl"
                : isImmersive
                  ? "text-6xl"
                  : "text-5xl",
            )}
          >
            {restaurant.name}
          </h2>
          <p
            className={cn(
              "mt-5 max-w-2xl leading-7 text-white/82",
              compact ? "text-sm" : "text-base",
            )}
          >
            {restaurant.description}
          </p>

          {socialActions.length || actionLinks.length ? (
            <div className="mt-6 flex max-w-3xl flex-wrap items-center gap-2">
              {socialActions.map((link) =>
                link.kind === "custom" ? (
                  <a
                    key={link.id}
                    aria-label={link.label}
                    className="inline-flex h-10 max-w-[11rem] items-center gap-2 rounded-full border border-white/25 bg-white/12 px-3 text-xs font-bold text-white shadow-lg shadow-black/10 backdrop-blur transition hover:bg-white/22"
                    href={link.url}
                    rel="noreferrer"
                    target="_blank"
                    title={link.label}
                  >
                    <SocialLinkIcon kind={link.kind} className="size-4 shrink-0" />
                    <span className="min-w-0 truncate">{link.label}</span>
                  </a>
                ) : (
                  <a
                    key={link.id}
                    aria-label={link.label}
                    className="grid size-10 place-items-center rounded-full border border-white/25 bg-white/12 text-white shadow-lg shadow-black/10 backdrop-blur transition hover:bg-white/22"
                    href={link.url}
                    rel="noreferrer"
                    target="_blank"
                    title={link.label}
                  >
                    <SocialLinkIcon kind={link.kind} className="size-4 invert" />
                  </a>
                ),
              )}
              {actionLinks.map((link) => (
                <a
                  key={link.id}
                  className="inline-flex h-10 max-w-[13rem] items-center gap-2 rounded-full border border-white/25 bg-white px-3 text-xs font-bold text-[var(--menu-title)] shadow-lg shadow-black/10 transition hover:bg-[var(--menu-button)] hover:text-white"
                  href={link.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  <ExternalLink className="size-4 shrink-0" />
                  <span className="min-w-0 truncate">{link.label}</span>
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {showMenuStub ? (
        <>
          <div
            className="border-b border-brand-charcoal/10 px-5 py-4"
            style={{
              background: isMinimal
                ? "rgba(255, 255, 255, 0.92)"
                : "color-mix(in srgb, var(--menu-background) 92%, white)",
            }}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {(locale === "es"
                  ? ["Bebidas", "Entradas", "Platos principales"]
                  : ["Drinks", "Starters", "Main Courses"]
                ).map((category) => (
                  <span
                    key={category}
                    className={cn(
                      "shrink-0 border border-brand-charcoal/10 bg-[var(--menu-container)] px-3 py-1.5 text-xs font-semibold text-[var(--menu-title)] shadow-sm",
                      isMinimal ? "rounded-md" : "rounded-full",
                    )}
                  >
                    {category}
                  </span>
                ))}
              </div>
              <span className="relative block h-9 w-full rounded-full border border-brand-charcoal/10 bg-[var(--menu-container)] lg:w-56">
                <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--menu-subtitle)]" />
                <span className="absolute left-9 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--menu-subtitle)]">
                  {locale === "es" ? "Buscar en el menú" : "Search the menu"}
                </span>
              </span>
            </div>
          </div>
          <div className="bg-[var(--menu-background)] p-5">
            <p className="text-xs font-bold uppercase text-[var(--brand-primary)]">
              {locale === "es" ? "Bebidas" : "Drinks"}
            </p>
            <p className="mt-1 text-2xl font-semibold text-[var(--menu-title)]">
              {locale === "es"
                ? "Vista previa de la sección"
                : "Menu section preview"}
            </p>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--menu-subtitle)]">
              {locale === "es"
                ? "Los títulos, tarjetas y superficies usan los colores elegidos para el menú público."
                : "Category headings, dish cards, and menu surfaces use the branding colors selected for the public menu."}
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
