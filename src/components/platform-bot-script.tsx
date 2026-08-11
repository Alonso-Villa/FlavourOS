"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

export function PlatformBotScript() {
  const pathname = usePathname();

  if (pathname?.startsWith("/menu/")) {
    return null;
  }

  return (
    <Script
      src="https://fast-bots.com/widget.js"
      data-agent="1BN2DUO5zCLArngXzjJh"
      strategy="afterInteractive"
    />
  );
}
