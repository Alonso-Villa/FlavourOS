"use client";

import { BookOpen, Check, Images, List, Palette } from "lucide-react";
import { useState } from "react";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { upsertRestaurant } from "@/lib/firebase/firestore";
import {
  getMenuFontStack,
  menuFontOptions,
  menuStyleOptions,
} from "@/lib/menu-branding";
import {
  getMenuThemeStyle,
  getRestaurantTheme,
  type MenuTheme,
} from "@/lib/menu-theme";
import { cn } from "@/lib/utils";
import { Restaurant } from "@/types";

const styleIcons = {
  editorial: BookOpen,
  minimal: List,
  immersive: Images,
};

const styleGuidance = {
  editorial: {
    bestFor: "Best for restaurants that want a story-led menu with balanced imagery.",
    changes: "Keeps a cinematic header while letting descriptions and sections stay easy to scan.",
  },
  minimal: {
    bestFor: "Best for high-volume service where guests need to move through the menu quickly.",
    changes: "Reduces visual weight, sharpens spacing, and presents dishes in a compact list.",
  },
  immersive: {
    bestFor: "Best for premium concepts that rely on photography and signature dishes.",
    changes: "Makes the cover, featured dishes, and image-led cards feel larger and more editorial.",
  },
} as const;

const previewCategories = ["Featured", "Main Courses", "Desserts"];

const previewDishes = [
  {
    name: "Oak-Smoked Brisket Plate",
    subtitle: "12-hour smoke, ranch beans",
    image:
      "https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=900&q=80",
  },
  {
    name: "Ranch Margarita",
    subtitle: "Smoked salt, lime, agave",
    image:
      "https://images.unsplash.com/photo-1605270012917-bf157c5a9541?auto=format&fit=crop&w=900&q=80",
  },
];

const colorControls: Array<{
  key: keyof MenuTheme;
  label: string;
  description: string;
}> = [
  {
    key: "primaryColor",
    label: "Accent color",
    description: "Section labels and small highlights.",
  },
  {
    key: "secondaryColor",
    label: "Hero/footer color",
    description: "Fallback hero color and footer surface.",
  },
  {
    key: "backgroundColor",
    label: "Background color",
    description: "Main page and sticky navigation wash.",
  },
  {
    key: "titleColor",
    label: "Title color",
    description: "Menu headings, dish names, and prices.",
  },
  {
    key: "subtitleColor",
    label: "Subtitle color",
    description: "Descriptions, subtitles, and helper text.",
  },
  {
    key: "buttonColor",
    label: "Highlighted button color",
    description: "Category hover states, badges, and primary actions.",
  },
  {
    key: "containerColor",
    label: "Container color",
    description: "Dish cards, search fields, and menu chips.",
  },
];

function isDirectVideoUrl(url?: string) {
  if (!url) {
    return false;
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
}: {
  restaurant: Restaurant;
}) {
  if (!restaurant.logo) {
    return null;
  }

  return (
    <span className="inline-flex max-h-14 max-w-44 items-center justify-center">
      <img
        alt=""
        className="max-h-12 max-w-40 object-contain"
        src={restaurant.logo}
      />
    </span>
  );
}

export function BrandingManager({
  restaurant,
  firebaseReady,
}: {
  restaurant: Restaurant;
  firebaseReady: boolean;
}) {
  const { locale, t } = useLocale();
  const [draft, setDraft] = useState({
    ...getRestaurantTheme(restaurant),
    fontFamily: restaurant.fontFamily,
    menuStyle: restaurant.menuStyle,
  });
  const [status, setStatus] = useState<string | null>(null);
  const isMinimal = draft.menuStyle === "minimal";
  const isImmersive = draft.menuStyle === "immersive";
  const theme = getRestaurantTheme(draft);
  const coverVideo = isDirectVideoUrl(restaurant.coverVideo)
    ? restaurant.coverVideo
    : "";
  const localizedPreviewCategories =
    locale === "es" ? ["Destacados", "Platos principales", "Postres"] : previewCategories;

  function localizedColorControl(control: (typeof colorControls)[number]) {
    const translations = {
      primaryColor: [
        t("branding.accentColor", "Accent color"),
        t(
          "branding.accentColorDetail",
          "Section labels and small highlights.",
        ),
      ],
      secondaryColor: [
        t("branding.heroColor", "Hero/footer color"),
        t(
          "branding.heroColorDetail",
          "Fallback hero color and footer surface.",
        ),
      ],
      backgroundColor: [
        t("branding.backgroundColor", "Background color"),
        t(
          "branding.backgroundColorDetail",
          "Main page and sticky navigation wash.",
        ),
      ],
      titleColor: [
        t("branding.titleColor", "Title color"),
        t(
          "branding.titleColorDetail",
          "Menu headings, dish names, and prices.",
        ),
      ],
      subtitleColor: [
        t("branding.subtitleColor", "Subtitle color"),
        t(
          "branding.subtitleColorDetail",
          "Descriptions, subtitles, and helper text.",
        ),
      ],
      buttonColor: [
        t("branding.buttonColor", "Highlighted button color"),
        t(
          "branding.buttonColorDetail",
          "Category hover states, badges, and primary actions.",
        ),
      ],
      containerColor: [
        t("branding.containerColor", "Container color"),
        t(
          "branding.containerColorDetail",
          "Dish cards, search fields, and menu chips.",
        ),
      ],
    } as const;

    const [label, description] = translations[control.key];
    return { label, description };
  }

  function localizedStyle(style: (typeof menuStyleOptions)[number]) {
    if (style.value === "editorial") {
      return {
        label: t("branding.editorial", style.label),
        description: t("branding.editorialDetail", style.description),
        bestFor: t(
          "branding.editorialBest",
          styleGuidance.editorial.bestFor,
        ),
        changes: t(
          "branding.editorialChanges",
          styleGuidance.editorial.changes,
        ),
      };
    }

    if (style.value === "minimal") {
      return {
        label: t("branding.minimal", style.label),
        description: t("branding.minimalDetail", style.description),
        bestFor: t("branding.minimalBest", styleGuidance.minimal.bestFor),
        changes: t(
          "branding.minimalChanges",
          styleGuidance.minimal.changes,
        ),
      };
    }

    return {
      label: t("branding.immersive", style.label),
      description: t("branding.immersiveDetail", style.description),
      bestFor: t("branding.immersiveBest", styleGuidance.immersive.bestFor),
      changes: t(
        "branding.immersiveChanges",
        styleGuidance.immersive.changes,
      ),
    };
  }

  async function saveBranding() {
    setStatus(null);
    if (firebaseReady) {
      await upsertRestaurant({
        id: restaurant.id,
        ...draft,
      });
      setStatus(t("branding.saved", "Branding saved."));
      return;
    }

    setStatus(
      t(
        "branding.demoSaved",
        "Demo mode: branding preview updated locally.",
      ),
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.76fr_1.24fr]">
      <div className="rounded-lg border border-brand-charcoal/10 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-brand-charcoal">
          {t("branding.controls", "Brand controls")}
        </h2>
        <p className="mt-2 rounded-lg bg-brand-cream px-3 py-2 text-sm leading-6 text-brand-charcoal/70">
          {t(
            "branding.controlsDetail",
            "These controls change how the public menu feels: color sets the accent system, font changes the menu voice, and style changes how much space photography gets versus fast scanning.",
          )}
        </p>
        <div className="mt-5 grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {colorControls.map((control) => {
              const localized = localizedColorControl(control);

              return (
                <label
                  key={control.key}
                  className="grid gap-2 text-sm font-medium text-brand-charcoal"
                >
                <span>{localized.label}</span>
                <span className="flex min-h-12 items-center gap-3 rounded-lg border border-brand-charcoal/10 bg-brand-cream p-1.5">
                  <input
                    aria-label={`${t("common.choose", "Choose")} ${localized.label.toLowerCase()}`}
                    className="h-9 w-14 cursor-pointer rounded-md border-0 bg-transparent p-0"
                    type="color"
                    value={draft[control.key]}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        [control.key]: event.target.value,
                      }))
                    }
                  />
                  <span className="min-w-0">
                    <span className="block font-mono text-sm font-semibold uppercase text-brand-charcoal/70">
                      {draft[control.key]}
                    </span>
                    <span className="mt-0.5 block text-xs font-normal leading-4 text-brand-charcoal/55">
                      {localized.description}
                    </span>
                  </span>
                </span>
                </label>
              );
            })}
          </div>
          <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
            {t("branding.font", "Font")}
            <select
              className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm text-brand-charcoal outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
              value={draft.fontFamily}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  fontFamily: event.target.value,
                }))
              }
            >
              {menuFontOptions.map((font) => (
                <option key={font.value} value={font.value}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>
          <div>
            <p className="text-sm font-medium text-brand-charcoal">
              {t("branding.menuStyle", "Menu style")}
            </p>
            <div className="mt-2 grid gap-2">
              {menuStyleOptions.map((style) => {
                const Icon = styleIcons[style.value];
                const selected = draft.menuStyle === style.value;
                const localized = localizedStyle(style);

                return (
                  <button
                    key={style.value}
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        menuStyle: style.value,
                      }))
                    }
                    className={`flex min-h-20 items-start gap-3 rounded-lg border p-3 text-left transition ${
                      selected
                        ? "border-brand-navy bg-brand-navy text-white"
                        : "border-brand-charcoal/10 bg-white text-brand-charcoal hover:bg-brand-cream"
                    }`}
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                        selected ? "bg-white/12" : "bg-brand-mint/30 text-brand-navy"
                      }`}
                    >
                      {selected ? <Check className="size-4" /> : <Icon className="size-4" />}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">
                        {localized.label}
                      </span>
                      <span
                        className={`mt-1 block text-xs leading-5 ${
                          selected ? "text-white/72" : "text-brand-charcoal/60"
                        }`}
                      >
                        {localized.description}
                      </span>
                      <span
                        className={`mt-2 block text-xs leading-5 ${
                          selected ? "text-white/72" : "text-brand-charcoal/55"
                        }`}
                      >
                        {localized.bestFor}
                      </span>
                      <span
                        className={`mt-1 block text-xs leading-5 ${
                          selected ? "text-white/62" : "text-brand-charcoal/50"
                        }`}
                      >
                        {localized.changes}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {status ? (
          <p className="mt-4 rounded-lg border border-brand-mint bg-brand-mint/25 px-3 py-2 text-sm font-semibold text-brand-navy">
            {status}
          </p>
        ) : null}
        <Button className="mt-5" onClick={saveBranding}>
          <Palette className="size-4" />
          {t("branding.save", "Save branding")}
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border border-brand-charcoal/10 bg-white shadow-sm">
        <div className="border-b border-brand-charcoal/10 p-5">
          <h2 className="text-lg font-semibold text-brand-charcoal">
            {t("branding.preview", "Public menu preview")}
          </h2>
          <p className="mt-1 text-sm leading-6 text-brand-charcoal/60">
            {t(
              "branding.previewDetail",
              "This preview focuses on the menu hero, category chips, and sample dish cards. Save branding to publish the selected colors, font, and layout style.",
            )}
          </p>
        </div>
        <div
          className="overflow-hidden text-[var(--menu-title)]"
          style={{
            ...getMenuThemeStyle(theme, getMenuFontStack(draft.fontFamily)),
            background: "var(--menu-background)",
          }}
        >
          <div
            className={cn(
              "relative overflow-hidden p-6",
              isMinimal ? "min-h-[280px] text-brand-charcoal" : "min-h-[360px] text-white",
            )}
            style={{
              background: isMinimal ? "#ffffff" : draft.secondaryColor,
            }}
          >
            {coverVideo ? (
              <video
                className={cn(
                  "absolute inset-0 h-full w-full object-cover",
                  isMinimal ? "opacity-10" : isImmersive ? "opacity-70" : "opacity-40",
                )}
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
                className={cn(
                  "absolute inset-0 h-full w-full object-cover",
                  isMinimal ? "opacity-10" : isImmersive ? "opacity-70" : "opacity-40",
                )}
                src={restaurant.coverImage}
              />
            ) : (
              <div className="absolute inset-0 bg-brand-charcoal/20" />
            )}
            {!isMinimal ? (
              <div
                className={cn(
                  "absolute inset-0",
                  isImmersive
                    ? "bg-gradient-to-t from-black/85 via-black/20 to-transparent"
                    : "bg-black/18",
                )}
              />
            ) : null}
            <div
              className={cn(
                "relative z-10 flex min-h-[232px] flex-col",
                isImmersive ? "justify-end" : "justify-center",
              )}
            >
              <div className="flex flex-wrap items-center gap-3">
                <PreviewLogo restaurant={restaurant} />
                <div>
                  <p
                    className={cn(
                      "text-xs font-bold uppercase",
                      isMinimal ? "text-brand-charcoal/55" : "text-white/70",
                    )}
                  >
                    {t("branding.heroPreview", "Hero preview")}
                  </p>
                  <h2
                    className={cn(
                      "font-semibold leading-tight",
                      isMinimal
                        ? "text-2xl"
                        : isImmersive
                          ? "text-5xl"
                          : "text-4xl",
                    )}
                  >
                    {restaurant.name}
                  </h2>
                </div>
              </div>
              <p
                className={cn(
                  "max-w-2xl",
                  isMinimal
                    ? "mt-5 text-base leading-7 text-brand-charcoal/70"
                    : "mt-6 text-lg leading-8 text-white/85",
                )}
              >
                {restaurant.description}
              </p>
            </div>
          </div>

          <div
            className="border-y border-brand-charcoal/10 px-5 py-4"
            style={{
              background: isImmersive
                ? "color-mix(in srgb, var(--menu-background) 82%, var(--brand-secondary))"
                : "var(--menu-background)",
            }}
          >
            <p
              className="mb-3 text-xs font-bold uppercase text-[var(--menu-subtitle)]"
            >
              {t("branding.categoryNavigation", "Category navigation")}
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {localizedPreviewCategories.map((item) => (
                <span
                  key={item}
                  className={cn(
                    "shrink-0 px-4 py-2 text-sm font-semibold",
                    isMinimal
                      ? "rounded-md border bg-[var(--menu-container)] text-[var(--menu-title)]"
                      : "rounded-full text-white",
                  )}
                  style={
                    isMinimal
                      ? {
                          borderColor: draft.buttonColor,
                        }
                      : { background: draft.buttonColor }
                  }
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-[var(--menu-background)] p-5">
            <div className="mb-4">
              <p className="text-xs font-bold uppercase text-[var(--brand-primary)]">
                {t("branding.dishLayout", "Dish layout preview")}
              </p>
              <h3
                className={cn(
                  "mt-1 font-semibold text-[var(--menu-title)]",
                  isMinimal ? "text-2xl" : "text-3xl",
                )}
              >
                {t("branding.signatures", "House signatures")}
              </h3>
            </div>
            <div
              className={cn(
                "grid gap-3",
                isMinimal ? "grid-cols-1" : "md:grid-cols-2",
              )}
            >
              {previewDishes.map((dish) => (
                <article
                  key={dish.name}
                  className={cn(
                    "overflow-hidden rounded-lg border",
                    "border-brand-charcoal/10 bg-[var(--menu-container)]",
                    isMinimal && "grid grid-cols-[110px_1fr]",
                  )}
                >
                  <div
                    className={cn(
                      isMinimal ? "h-full min-h-28" : isImmersive ? "aspect-[4/3]" : "aspect-[16/10]",
                    )}
                  >
                    <img
                      alt=""
                      className="h-full w-full object-cover"
                      src={dish.image}
                    />
                  </div>
                  <div className="p-4">
                    <p className="font-semibold text-[var(--menu-title)]">
                      {dish.name}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[var(--menu-subtitle)]">
                      {dish.subtitle}
                    </p>
                    {!isMinimal ? (
                      <p className="mt-3 text-sm leading-6 text-[var(--menu-subtitle)]">
                        {t(
                          "branding.sampleCard",
                          "Sample card shows how photos, spacing, and brand color change.",
                        )}{" "}
                        {localizedStyle(
                          menuStyleOptions.find(
                            (style) => style.value === draft.menuStyle,
                          ) || menuStyleOptions[0],
                        ).label}
                        .
                      </p>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
