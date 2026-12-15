import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-md text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#15803D] text-white hover:bg-[#166534] active:bg-[#14532D] border border-transparent',
        secondary:
          'bg-white text-[#111827] border border-slate-300 hover:bg-slate-50 active:bg-slate-100',
        ghost:
          'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-[#111827] border border-transparent',
        destructive:
          'bg-[#B91C1C] text-white hover:bg-[#991B1B] border border-transparent',
        outlineDanger:
          'bg-white text-[#B91C1C] border border-red-300 hover:bg-red-50',
        outlineWarning:
          'bg-white text-[#B45309] border border-amber-300 hover:bg-amber-50',
      },
      size: {
        sm: 'h-9 px-3 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-11 px-5 text-sm', // >=44px touch target for warehouse & mobile salesman
        touch: 'min-h-[44px] min-w-[44px] px-4 py-2.5 text-sm',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);

Button.displayName = 'Button';
