import type { CSSProperties } from "react";
import type { Restaurant } from "@/types";

export type MenuTheme = {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  titleColor: string;
  subtitleColor: string;
  buttonColor: string;
  containerColor: string;
};

export const defaultMenuTheme: MenuTheme = {
  primaryColor: "#A30000",
  secondaryColor: "#0A487B",
  backgroundColor: "#F7F8FA",
  titleColor: "#323232",
  subtitleColor: "#737373",
  buttonColor: "#A30000",
  containerColor: "#FFFFFF",
};

export function getRestaurantTheme(
  restaurant: Partial<Restaurant>,
): MenuTheme {
  return {
    primaryColor: restaurant.primaryColor || defaultMenuTheme.primaryColor,
    secondaryColor: restaurant.secondaryColor || defaultMenuTheme.secondaryColor,
    backgroundColor: restaurant.backgroundColor || defaultMenuTheme.backgroundColor,
    titleColor: restaurant.titleColor || defaultMenuTheme.titleColor,
    subtitleColor: restaurant.subtitleColor || defaultMenuTheme.subtitleColor,
    buttonColor:
      restaurant.buttonColor ||
      restaurant.primaryColor ||
      defaultMenuTheme.buttonColor,
    containerColor: restaurant.containerColor || defaultMenuTheme.containerColor,
  };
}

export function getMenuThemeStyle(
  theme: MenuTheme,
  fontFamily?: string,
): CSSProperties {
  return {
    "--brand-primary": theme.primaryColor,
    "--brand-secondary": theme.secondaryColor,
    "--menu-background": theme.backgroundColor,
    "--menu-title": theme.titleColor,
    "--menu-subtitle": theme.subtitleColor,
    "--menu-button": theme.buttonColor,
    "--menu-container": theme.containerColor,
    ...(fontFamily ? { fontFamily } : {}),
  } as CSSProperties;
}
