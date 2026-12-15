"use client";

import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const indicatorVariants = cva(
  "h-full w-full flex-1 transition-transform duration-200 ease-[var(--ease-out)]",
  {
    variants: {
      tone: {
        default: "bg-primary",
        primary: "bg-primary",
        success: "bg-[var(--success)]",
        warning: "bg-[var(--warning)]",
        destructive: "bg-destructive",
      },
    },
    defaultVariants: {
      tone: "default",
    },
  },
);

export interface ProgressProps
  extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>,
    VariantProps<typeof indicatorVariants> {
  indeterminate?: boolean;
}

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  ProgressProps
>(({ className, value, tone, indeterminate = false, ...props }, ref) => {
  const clamped = Math.max(0, Math.min(100, value ?? 0));

  return (
    <ProgressPrimitive.Root
      ref={ref}
      value={indeterminate ? undefined : clamped}
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-secondary",
        className,
      )}
      {...props}
    >
      {indeterminate ? (
        <ProgressPrimitive.Indicator
          className={cn(
            indicatorVariants({ tone }),
            "w-2/5 animate-pulse rounded-full",
          )}
        />
      ) : (
        <ProgressPrimitive.Indicator
          className={cn(indicatorVariants({ tone }))}
          style={{ transform: `translateX(-${100 - clamped}%)` }}
        />
      )}
    </ProgressPrimitive.Root>
  );
});
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
