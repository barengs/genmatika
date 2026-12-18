import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1688D4] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[#0B2857] text-white hover:bg-[#133975] shadow-xs",
        cta: "bg-[#FF9418] text-white hover:bg-[#E07B00] shadow-sm font-semibold",
        electric: "bg-[#1688D4] text-white hover:bg-[#1173B5] shadow-xs",
        success: "bg-[#159B79] text-white hover:bg-[#118265] shadow-xs",
        destructive: "bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs",
        outline:
          "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-slate-50 dark:hover:bg-slate-800",
        ghost:
          "text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[var(--text-primary)]",
        subtle:
          "bg-[#1688D4]/10 text-[#1688D4] hover:bg-[#1688D4]/20 dark:bg-[#1688D4]/20 dark:text-[#38BDF8]",
        link: "text-[#1688D4] underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
