"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-2xl border border-line bg-surface-2/60 px-3.5 text-sm text-fg outline-none transition placeholder:text-muted/70 focus:border-accent focus:bg-surface-2 focus:ring-2 focus:ring-accent/25 disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "w-full rounded-2xl border border-line bg-surface-2/60 px-3.5 py-3 text-sm leading-6 text-fg outline-none transition placeholder:text-muted/70 focus:border-accent focus:bg-surface-2 focus:ring-2 focus:ring-accent/25 disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
