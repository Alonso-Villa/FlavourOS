import { LucideIcon } from "lucide-react";
import { Panel } from "@/components/ui/section";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  className,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <Panel className={cn("p-5", className)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-charcoal/60">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-brand-charcoal">
            {value}
          </p>
        </div>
        <span className="grid size-11 place-items-center rounded-lg bg-brand-mint/25 text-brand-navy">
          <Icon className="size-5" />
        </span>
      </div>
      <p className="mt-4 text-sm leading-6 text-brand-charcoal/70">{detail}</p>
    </Panel>
  );
}
