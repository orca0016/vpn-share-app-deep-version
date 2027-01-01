"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * RTL-first switch (the whole app is `dir="rtl"`): the thumb rests on the right
 * and slides to the left when checked.
 */
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-6 w-11 shrink-0 cursor-pointer items-center justify-start rounded-full border border-line bg-surface-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-[-2px] rounded-full bg-surface shadow transition-transform duration-200 will-change-transform data-[state=checked]:translate-x-[-22px]" />
    </SwitchPrimitive.Root>
  );
}
