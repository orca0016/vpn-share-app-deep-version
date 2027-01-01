"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Home, QrCode, Settings, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { ThemeSync } from "@/components/theme-sync";
import { Dot } from "@/components/ui/badge";
import { useEnginePolling } from "@/lib/hooks";
import { useRuntime } from "@/lib/stores/runtime";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "خانه", icon: Home },
  { href: "/qr/", label: "کیو‌آر", icon: QrCode },
  { href: "/logs/", label: "لاگ", icon: FileText },
  { href: "/settings/", label: "تنظیمات", icon: Settings },
] as const;

function normalize(path: string): string {
  return path.replace(/\/+$/, "") || "/";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const current = normalize(pathname ?? "/");
  const running = useRuntime((s) => s.status.running);
  const vpnActive = useRuntime((s) => s.status.vpnActive);

  useEnginePolling();

  const statusLabel = running ? "سرور فعال" : vpnActive ? "VPN فعال" : "غیرفعال";
  const statusTone = running ? "success" : vpnActive ? "accent" : "muted";

  return (
    <>
      <ThemeSync />
      <header className="safe-top sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 pb-3 pt-1">
          <Link href="/" className="flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent/50">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent text-accent-fg shadow-lg shadow-accent/25">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-bold">VpnShare</span>
              <span className="text-[10px] text-muted">پروکسی مقید به VPN</span>
            </span>
          </Link>

          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium",
              running ? "border-success/30 bg-success/12 text-success" : "border-line bg-surface-2 text-muted",
            )}
            aria-live="polite"
          >
            <Dot tone={statusTone} pulse={running} />
            {statusLabel}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4">{children}</main>

      <nav
        aria-label="ناوبری اصلی"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-bg/85 backdrop-blur-xl"
      >
        <ul className="mx-auto flex w-full max-w-2xl items-stretch justify-between gap-1 px-3 pt-2">
          {NAV_ITEMS.map((item) => {
            const active = current === normalize(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-1.5 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                    active ? "bg-accent-soft text-accent" : "text-muted hover:text-fg",
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Toaster
        position="top-center"
        dir="rtl"
        toastOptions={{
          style: {
            background: "var(--surface)",
            color: "var(--fg)",
            border: "1px solid var(--line)",
            fontFamily: "var(--font-sans)",
          },
        }}
      />
    </>
  );
}
