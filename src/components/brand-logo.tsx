import { cn } from "@/lib/utils";

export function BrandLogo({
  className,
  imageClassName,
  variant = "default",
}: {
  className?: string;
  imageClassName?: string;
  variant?: "default" | "light";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg bg-transparent px-3 py-2",
        className,
      )}
    >
      <img
        alt="FlavourOS"
        className={cn("h-8 w-auto", imageClassName)}
        src={variant === "light" ? "/Logo_light.png" : "/Logo.png"}
      />
    </span>
  );
}
