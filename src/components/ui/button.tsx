import Link from "next/link";
import { cn } from "@/lib/utils";

const variants = {
  primary:
    "border border-transparent bg-brand-navy text-white shadow-sm hover:bg-brand-charcoal",
  secondary:
    "border border-brand-navy/15 bg-white text-brand-navy shadow-sm hover:border-brand-navy/30 hover:bg-brand-cream",
  ghost: "border border-transparent text-brand-charcoal hover:bg-brand-mint/25",
  dark: "border border-white/20 bg-white/10 text-white backdrop-blur hover:bg-white/15",
  mint: "border border-brand-mint bg-brand-mint text-brand-navy shadow-sm hover:bg-brand-mint/85",
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
};

export function Button({
  className,
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-brand-mint/70 disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

type ButtonLinkProps = React.ComponentProps<typeof Link> & {
  variant?: keyof typeof variants;
};

export function ButtonLink({
  className,
  variant = "primary",
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-brand-mint/70",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
