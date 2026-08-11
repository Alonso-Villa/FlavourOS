"use client";

import { useEffect } from "react";
import { useDashboardHeader } from "@/components/dashboard/dashboard-header-context";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  const dashboardHeader = useDashboardHeader();

  useEffect(() => {
    dashboardHeader?.setHeader({
      eyebrow,
      title,
      description,
      action,
    });
  }, [action, dashboardHeader, description, eyebrow, title]);

  if (dashboardHeader) {
    return null;
  }

  return (
    <div className="flex flex-col gap-5 border-b border-brand-charcoal/10 pb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        {eyebrow ? (
          <p className="mb-2 text-xs font-bold uppercase text-brand-navy">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-4xl text-brand-navy sm:text-5xl">{title}</h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-sm leading-6 text-brand-charcoal/70">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-brand-charcoal/10 bg-white shadow-sm shadow-brand-charcoal/[0.03]",
        className,
      )}
    >
      {children}
    </section>
  );
}
