import * as React from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'border-transparent bg-brand text-white hover:bg-brand-dark active:bg-brand-deep',
        secondary: 'border-slate-300 bg-white text-ink hover:bg-slate-50 active:bg-slate-100',
        ghost: 'border-transparent bg-transparent text-slate-700 hover:bg-slate-100 hover:text-ink',
        destructive: 'border-transparent bg-danger text-white hover:bg-danger-dark',
        outlineDanger: 'border-red-300 bg-white text-danger hover:bg-red-50',
        outlineWarning: 'border-amber-300 bg-white text-warning hover:bg-amber-50',
      },
      size: {
        sm: 'h-9 px-3 text-xs',
        md: 'h-10 px-4',
        /** At least 44px, for the warehouse floor and phones. */
        lg: 'min-h-11 min-w-11 px-5',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type Variants = VariantProps<typeof buttonVariants>;

export const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & Variants>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

/** Navigation that looks like a button. It stays a real link, so it opens in a new tab as expected. */
export function ButtonLink({ className, variant, size, ...props }: LinkProps & Variants) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
