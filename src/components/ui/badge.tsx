import { cn } from "@/lib/utils";

export function Badge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-full border border-brand-navy/15 bg-white px-3 text-xs font-semibold text-brand-charcoal shadow-sm",
        className,
      )}
    >
      {children}
    </span>
  );
}
