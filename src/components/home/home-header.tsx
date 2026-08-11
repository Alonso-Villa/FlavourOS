"use client";

import { BrandLogo } from "@/components/brand-logo";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useEffect, useState } from "react";

type HomeHeaderProps = {
  labels: {
    login: string;
    start: string;
    languageLabel: string;
  };
  language: "en" | "es";
  onLanguageChange: (language: "en" | "es") => void;
};

export function HomeHeader({
  labels,
  language,
  onLanguageChange,
}: HomeHeaderProps) {
  const [showLogo, setShowLogo] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("home-hero");

    if (!hero) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowLogo(!entry.isIntersecting);
      },
      {
        rootMargin: "-88px 0px 0px 0px",
        threshold: 0,
      },
    );

    observer.observe(hero);

    return () => observer.disconnect();
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 py-3 sm:px-8 sm:py-5">
      <div
        className={cn(
          "mx-auto flex max-w-7xl items-center justify-between gap-2 transition-all duration-300",
          showLogo
            ? "rounded-lg border border-brand-charcoal/10 bg-brand-cream/20 px-2 py-2 shadow-sm backdrop-blur-sm sm:px-3"
            : "px-0 py-0",
        )}
      >
        <Link
          aria-label="FlavourOS home"
          aria-hidden={!showLogo}
          className={cn(
            "shrink-0 overflow-hidden transition-all duration-300",
            showLogo
              ? "w-[112px] translate-y-0 opacity-100 sm:w-auto"
              : "pointer-events-none w-0 -translate-y-1 opacity-0",
          )}
          href="/"
          tabIndex={showLogo ? undefined : -1}
        >
          <BrandLogo className="px-0 py-0" imageClassName="h-7 sm:h-8" />
        </Link>

        <div className="ml-auto flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
          <div
            aria-label={labels.languageLabel}
            className={cn(
              "hidden shrink-0 grid-cols-2 rounded-lg border p-1 text-xs font-bold shadow-sm backdrop-blur sm:grid",
              showLogo
                ? "border-brand-navy/15 bg-white/20 text-brand-navy"
                : "border-white/20 bg-white/15 text-brand-navy",
            )}
            role="group"
          >
            {(["en", "es"] as const).map((option) => (
              <button
                key={option}
                aria-pressed={language === option}
                className={cn(
                  "h-8 min-w-8 rounded-md px-1.5 uppercase transition sm:h-9 sm:min-w-10 sm:px-2",
                  language === option
                    ? "bg-brand-navy text-white"
                    : "text-brand-navy/70 hover:bg-brand-cream/70 hover:text-brand-navy",
                )}
                onClick={() => onLanguageChange(option)}
                type="button"
              >
                {option}
              </button>
            ))}
          </div>
          <ButtonLink
            href="/login"
            variant="secondary"
            className="h-10 px-3 text-xs sm:h-11 sm:px-4 sm:text-sm"
          >
            {labels.login}
          </ButtonLink>
          <ButtonLink
            href="/register"
            className="h-10 px-3 text-xs sm:h-11 sm:px-4 sm:text-sm"
          >
            {labels.start}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
