"use client";

import { Languages } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";

export function LanguageToggle({
  compact = false,
  className,
  inverted = false,
}: {
  compact?: boolean;
  className?: string;
  inverted?: boolean;
}) {
  const { locale, setLocale, t } = useLocale();

  return (
    <div
      aria-label={t("language.label", "Language")}
      className={cn(
        "inline-grid shrink-0 grid-cols-[auto_1fr_1fr] items-center rounded-lg border p-1 text-xs font-bold shadow-sm backdrop-blur",
        inverted
          ? "border-white/15 bg-white/10 text-white"
          : "border-brand-navy/15 bg-white/80 text-brand-navy",
        className,
      )}
      role="group"
    >
      {!compact ? <Languages className="mx-1.5 size-3.5" /> : null}
      {(["en", "es"] as const).map((option) => (
        <button
          key={option}
          aria-label={
            option === "en"
              ? t("language.english", "English")
              : t("language.spanish", "Spanish")
          }
          aria-pressed={locale === option}
          className={cn(
            "h-8 min-w-8 rounded-md px-1.5 uppercase transition",
            locale === option
              ? inverted
                ? "bg-brand-mint text-brand-navy"
                : "bg-brand-navy text-white"
              : inverted
                ? "text-white/70 hover:bg-white/10 hover:text-white"
                : "text-brand-navy/65 hover:bg-brand-cream",
          )}
          onClick={() => setLocale(option)}
          type="button"
        >
          {option}
        </button>
      ))}
    </div>
  );
}
