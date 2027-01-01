import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Tone = "accent" | "success" | "warn" | "danger" | "muted";

const tones: Record<Tone, string> = {
  accent: "bg-accent-soft text-accent border-accent/30",
  success: "bg-success/12 text-success border-success/30",
  warn: "bg-warn/12 text-warn border-warn/30",
  danger: "bg-danger/12 text-danger border-danger/30",
  muted: "bg-surface-2 text-muted border-line",
};

export function Badge({
  tone = "muted",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Dot({ tone = "muted", pulse = false }: { tone?: Tone; pulse?: boolean }) {
  const color = {
    accent: "bg-accent",
    success: "bg-success",
    warn: "bg-warn",
    danger: "bg-danger",
    muted: "bg-muted",
  }[tone];
  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0">
      <span className={cn("absolute inset-0 rounded-full", color, pulse && "animate-ping opacity-60")} />
      <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", color)} />
    </span>
  );
}
