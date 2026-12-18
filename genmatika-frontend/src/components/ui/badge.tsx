import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[#0B2857]/10 text-[#0B2857] dark:bg-blue-500/20 dark:text-blue-200",
        info: "bg-[#1688D4]/12 text-[#1688D4] dark:bg-sky-500/20 dark:text-sky-300",
        success: "bg-[#159B79]/12 text-[#159B79] dark:bg-emerald-500/20 dark:text-emerald-300",
        warning: "bg-[#F59E0B]/15 text-[#B45309] dark:bg-amber-500/20 dark:text-amber-300",
        danger: "bg-[#DC2626]/12 text-[#DC2626] dark:bg-red-500/20 dark:text-red-300",
        purple: "bg-[#7546B8]/12 text-[#7546B8] dark:bg-purple-500/20 dark:text-purple-300",
        orange: "bg-[#FF9418]/15 text-[#C26A00] dark:bg-orange-500/20 dark:text-orange-300",
        outline: "border border-[var(--border-subtle)] text-[var(--text-secondary)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
