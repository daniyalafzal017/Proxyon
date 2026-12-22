import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-zinc-700 bg-zinc-800 text-zinc-100',
        secondary: 'border-[#27272A] bg-zinc-900 text-zinc-300',
        outline: 'border-[#27272A] bg-transparent text-zinc-300',
        allow: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
        redact: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
        block: 'border-rose-500/30 bg-rose-500/10 text-rose-400',
        loop_detected: 'border-violet-500/30 bg-violet-500/10 text-violet-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
