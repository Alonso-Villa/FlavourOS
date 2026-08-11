"use client";

import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  QrCode,
  Share2,
} from "lucide-react";
import QRCode from "qrcode";
import { useState } from "react";

export function QrGenerator({
  url,
  restaurantId,
}: {
  url: string;
  restaurantId: string;
}) {
  const { t } = useLocale();
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const customizeUrl = `https://www.free-qrcode.com/value/${encodeURIComponent(url)}`;

  async function ensurePreview() {
    if (preview) {
      return preview;
    }

    const nextPreview = await QRCode.toDataURL(url, {
      margin: 2,
      width: 720,
      color: {
        dark: "#1F2D60",
        light: "#FFFCF7",
      },
    });
    setPreview(nextPreview);
    return nextPreview;
  }

  async function downloadPng() {
    setBusy(true);
    const dataUrl = await ensurePreview();
    const link = document.createElement("a");
    link.download = "flavouros-menu-qr.png";
    link.href = dataUrl;
    link.click();
    await trackAnalyticsEvent({ restaurantId, eventType: "qr_download" });
    setBusy(false);
  }

  async function downloadSvg() {
    setBusy(true);
    const svg = await QRCode.toString(url, {
      type: "svg",
      margin: 2,
      color: {
        dark: "#1F2D60",
        light: "#FFFCF7",
      },
    });
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const link = document.createElement("a");
    link.download = "flavouros-menu-qr.svg";
    link.href = URL.createObjectURL(blob);
    link.click();
    URL.revokeObjectURL(link.href);
    await trackAnalyticsEvent({ restaurantId, eventType: "qr_download" });
    setBusy(false);
  }

  async function copyUrl() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function shareUrl() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: t("qr.shareTitle", "View our menu"),
          text: t("qr.shareText", "Explore our latest menu on FlavourOS."),
          url,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }

    await copyUrl();
  }

  return (
    <div className="grid gap-5 rounded-lg border border-brand-charcoal/10 bg-white p-5 shadow-sm lg:grid-cols-[220px_1fr]">
      <div className="grid aspect-square place-items-center rounded-lg border border-brand-charcoal/10 bg-brand-cream p-4">
        {preview ? (
          <img
            alt={t("qr.generatedAlt", "Generated menu QR code")}
            className="h-full w-full"
            src={preview}
          />
        ) : (
          <QrCode className="size-24 text-brand-navy/25" />
        )}
      </div>
      <div className="flex flex-col justify-between gap-5">
        <div>
          <p className="text-2xl font-semibold text-brand-navy">
            {t(
              "qr.title",
              "Let your customers find you by sharing the following link and QR Code",
            )}
          </p>
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-brand-charcoal/10 bg-brand-cream p-1.5">
            <p className="min-w-0 flex-1 break-all px-2 text-sm font-medium text-brand-charcoal">
              {url}
            </p>
            <button
              aria-label={t("qr.copyUrl", "Copy menu URL")}
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-navy shadow-sm transition hover:bg-brand-mint/30 focus:outline-none focus:ring-2 focus:ring-brand-mint/70"
              onClick={copyUrl}
              title={t("qr.copyUrl", "Copy menu URL")}
              type="button"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </button>
            <button
              aria-label={t("qr.shareUrl", "Share menu URL")}
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-navy shadow-sm transition hover:bg-brand-mint/30 focus:outline-none focus:ring-2 focus:ring-brand-mint/70"
              onClick={shareUrl}
              title={t("qr.shareUrl", "Share menu URL")}
              type="button"
            >
              <Share2 className="size-4" />
            </button>
          </div>
          <p
            aria-live="polite"
            className="mt-1 min-h-5 text-xs font-medium text-brand-charcoal/55"
          >
            {copied ? t("qr.copied", "Menu link copied.") : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 items-start">
          <Button onClick={downloadPng} disabled={busy}>
            <Download className="size-4" />
            {t("qr.generatePng", "Generate PNG")}
          </Button>
          <Button onClick={downloadSvg} variant="secondary" disabled={busy}>
            <FileCode2 className="size-4" />
            {t("qr.generateSvg", "Generate SVG")}
          </Button>
          <div className="flex flex-col gap-1">

            <a
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-transparent bg-brand-mint px-4 text-sm font-semibold text-brand-navy shadow-sm transition hover:bg-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-mint/70"
              href={customizeUrl}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="size-4" />
              {t("qr.customized", "Customized QR")}
            </a>
            <span className="text-xs font-light text-brand-charcoal/50">
              {t("qr.poweredBy", "Powered by Free-QRCode")}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
