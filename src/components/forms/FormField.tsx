import { useId, type ReactNode } from 'react';
import { Label } from '@/src/components/ui/FormControls';
import { cn } from '@/src/lib/utils';

interface ControlProps {
  id: string;
  hasError: boolean;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

/** Ties a label, a hint and an error message to one input, so screen readers announce all three. */
export function FormField({
  label,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('min-w-0', className)}>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {children({ id, hasError: Boolean(error), 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-slate-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
