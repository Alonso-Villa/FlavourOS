import { Link as LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const socialIconSources = {
  instagram: "/instagram.svg",
  facebook: "/facebook.svg",
  linkedin: "/linkedin.svg",
} as const;

export type SocialLinkKind = keyof typeof socialIconSources | "custom";

export function SocialLinkIcon({
  kind,
  className,
}: {
  kind: SocialLinkKind;
  className?: string;
}) {
  if (kind !== "custom") {
    return (
      <img
        alt=""
        aria-hidden="true"
        className={cn("size-5", className)}
        src={socialIconSources[kind]}
      />
    );
  }

  return <LinkIcon className={cn("size-5", className)} />;
}
