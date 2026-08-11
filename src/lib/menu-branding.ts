import type { Restaurant } from "@/types";

export const menuFontOptions = [
  { label: "Poppins", value: "Poppins" },
  { label: "Karimun", value: "Karimun" },
  { label: "Georgia", value: "Georgia" },
  { label: "Baskerville", value: "Baskerville" },
  { label: "Helvetica", value: "Helvetica" },
  { label: "Arial", value: "Arial" },
  { label: "Verdana", value: "Verdana" },
  { label: "Trebuchet", value: "Trebuchet MS" },
  { label: "Times New Roman", value: "Times New Roman" },
  { label: "Courier New", value: "Courier New" },
] as const;

const fontStacks: Record<string, string> = {
  Poppins: '"Poppins", Arial, sans-serif',
  Karimun: '"Karimun", Georgia, serif',
  Georgia: 'Georgia, "Times New Roman", serif',
  Baskerville: 'Baskerville, "Times New Roman", serif',
  Helvetica: 'Helvetica, Arial, sans-serif',
  Arial: 'Arial, Helvetica, sans-serif',
  Verdana: 'Verdana, Geneva, sans-serif',
  "Trebuchet MS": '"Trebuchet MS", Arial, sans-serif',
  "Times New Roman": '"Times New Roman", Times, serif',
  "Courier New": '"Courier New", Courier, monospace',
};

export function getMenuFontStack(fontFamily: string) {
  return fontStacks[fontFamily] || `"${fontFamily}", Arial, sans-serif`;
}

export const menuStyleOptions: Array<{
  value: Restaurant["menuStyle"];
  label: string;
  description: string;
}> = [
  {
    value: "editorial",
    label: "Editorial",
    description: "Balanced photography and text with story-led menu sections.",
  },
  {
    value: "minimal",
    label: "Minimal",
    description: "A compact header and clean list layout for fast scanning.",
  },
  {
    value: "immersive",
    label: "Immersive",
    description: "Large imagery and visual dish cards for a premium experience.",
  },
];
