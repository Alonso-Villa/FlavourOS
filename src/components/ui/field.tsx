import { cn } from "@/lib/utils";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

export function Field({ label, hint, error, className, id, ...props }: FieldProps) {
  const fieldId = id || props.name || label;

  return (
    <label className="grid gap-2 text-sm font-medium text-brand-charcoal" htmlFor={fieldId}>
      <span>{label}</span>
      <input
        id={fieldId}
        className={cn(
          "h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm text-brand-charcoal outline-none transition placeholder:text-brand-charcoal/45 focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35",
          className,
        )}
        {...props}
      />
      {hint ? <span className="text-xs font-normal text-brand-charcoal/60">{hint}</span> : null}
      {error ? <span className="text-xs font-semibold text-red-600">{error}</span> : null}
    </label>
  );
}

type TextareaFieldProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string;
};

export function TextareaField({
  label,
  error,
  className,
  id,
  ...props
}: TextareaFieldProps) {
  const fieldId = id || props.name || label;

  return (
    <label className="grid gap-2 text-sm font-medium text-brand-charcoal" htmlFor={fieldId}>
      <span>{label}</span>
      <textarea
        id={fieldId}
        className={cn(
          "min-h-28 rounded-lg border border-brand-charcoal/10 bg-white px-3 py-3 text-sm text-brand-charcoal outline-none transition placeholder:text-brand-charcoal/45 focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35",
          className,
        )}
        {...props}
      />
      {error ? <span className="text-xs font-semibold text-red-600">{error}</span> : null}
    </label>
  );
}
