import * as React from 'react';
import { cn } from '@/src/lib/utils';

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }
>(({ className, children, required, ...props }, ref) => (
  <label
    ref={ref}
    className={cn(
      'block text-sm font-semibold text-[#111827] mb-1.5',
      className,
    )}
    {...props}
  >
    {children}
    {required && (
      <span className="text-[#B91C1C] ml-1" aria-hidden="true">
        *
      </span>
    )}
  </label>
));
Label.displayName = 'Label';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'w-full min-h-[40px] rounded-md border bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-slate-400 transition-colors',
      'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#15803D] focus-visible:border-[#15803D]',
      'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
      hasError ? 'border-[#B91C1C] bg-red-50/30' : 'border-slate-300',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full min-h-[88px] rounded-md border bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-slate-400 transition-colors',
      'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#15803D] focus-visible:border-[#15803D]',
      'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
      hasError ? 'border-[#B91C1C] bg-red-50/30' : 'border-slate-300',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }
>(({ className, hasError, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'w-full min-h-[40px] rounded-md border bg-white px-3 py-2 text-sm text-[#111827] transition-colors',
      'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#15803D] focus-visible:border-[#15803D]',
      'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
      hasError ? 'border-[#B91C1C] bg-red-50/30' : 'border-slate-300',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

export function FieldError({
  id,
  message,
}: {
  id?: string;
  message?: string;
}) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
      {message}
    </p>
  );
}
