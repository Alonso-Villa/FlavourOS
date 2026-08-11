"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/locale-provider";

export function AuthExperiencePanel() {
  const { t } = useLocale();

  return (
    <div className="absolute bottom-8 left-8 right-8 rounded-lg border border-transparent bg-white/10 p-6 text-white backdrop-blur-xl">
      <h2 className="mt-3 max-w-xl text-4xl font-semibold">
        {t(
          "auth.hero",
          "Build menus that feel like the restaurant, not a PDF upload.",
        )}
      </h2>
      <Link
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand-mint px-4 text-sm font-semibold text-brand-navy"
        href="/menu/qbiche"
      >
        {t("auth.previewSample", "Preview Menu Sample")}
      </Link>
    </div>
  );
}
