import * as React from 'react';
import { cn } from '@/src/lib/utils';

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }
>(({ className, children, required, ...props }, ref) => (
  <label
    ref={ref}
    className={cn('mb-1.5 block text-sm font-semibold text-ink', className)}
    {...props}
  >
    {children}
    {required && <span className="ml-1 font-normal text-slate-600">(required)</span>}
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
      'w-full min-h-11 rounded-md border bg-white px-3 py-2 text-base text-ink sm:text-sm placeholder:text-slate-500 transition-colors',
      'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
      hasError ? 'border-danger bg-red-50/30' : 'border-slate-400',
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
      'w-full min-h-[88px] rounded-md border bg-white px-3 py-2 text-base text-ink sm:text-sm placeholder:text-slate-500 transition-colors',
      'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
      hasError ? 'border-danger bg-red-50/30' : 'border-slate-400',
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
      'w-full min-h-11 rounded-md border bg-white px-3 py-2 text-base text-ink sm:text-sm transition-colors',
      'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
      hasError ? 'border-danger bg-red-50/30' : 'border-slate-400',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';
