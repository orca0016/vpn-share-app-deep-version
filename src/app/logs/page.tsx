"use client";

import { Check, ClipboardCopy, ScrollText, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fa, formatClock, formatDateTime } from "@/lib/format";
import { useHydrated } from "@/lib/hooks";
import { useRuntime } from "@/lib/stores/runtime";
import type { LogLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEVEL_STYLES: Record<LogLevel, { tone: "accent" | "success" | "warn" | "danger"; label: string; row: string }> = {
  info: { tone: "accent", label: "اطلاع", row: "border-line" },
  success: { tone: "success", label: "موفق", row: "border-success/30" },
  warn: { tone: "warn", label: "هشدار", row: "border-warn/30" },
  error: { tone: "danger", label: "خطا", row: "border-danger/30" },
};

export default function LogsPage() {
  const hydrated = useHydrated();
  const logs = useRuntime((s) => s.logs);
  const clearLogs = useRuntime((s) => s.clearLogs);
  const status = useRuntime((s) => s.status);
  const [copied, setCopied] = useState(false);

  const plainText = useMemo(
    () =>
      [...logs]
        .reverse()
        .map((entry) => `[${formatDateTime(entry.ts)}] [${entry.level.toUpperCase()}] ${entry.message}`)
        .join("\n"),
    [logs],
  );

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(plainText || "لاگی ثبت نشده است.");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      toast.success("لاگ‌ها کپی شدند");
    } catch {
      toast.error("کپی ممکن نشد");
    }
  };

  if (!hydrated) {
    return <div className="h-72 animate-pulse rounded-3xl border border-line bg-surface/60" aria-busy="true" />;
  }

  return (
    <div className="space-y-3">
      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-accent" aria-hidden />
            لاگ رویدادها
            <Badge tone="muted" className="ms-auto">
              {fa(logs.length)} رویداد
            </Badge>
          </CardTitle>
          <CardDescription>
            برای عیب‌یابی، متن لاگ را کپی کنید و همراه توضیح مشکل ارسال کنید. لاگ‌ها روی همین دستگاه نگه داشته می‌شوند.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button className="h-11 flex-1" variant="secondary" onClick={copyAll} disabled={logs.length === 0}>
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <ClipboardCopy className="h-4 w-4" aria-hidden />}
              کپی همه لاگ‌ها
            </Button>
            <Button
              className="h-11"
              variant="ghost"
              onClick={() => {
                clearLogs();
                toast.success("لاگ‌ها پاک شدند");
              }}
              disabled={logs.length === 0}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              پاک کردن
            </Button>
          </div>

          {logs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line p-6 text-center">
              <p className="text-xs leading-6 text-muted">
                هنوز رویدادی ثبت نشده است. با زدن دکمه «راه‌اندازی سرور پروکسی» در صفحه اصلی، وضعیت اتصال و خطاها اینجا
                نمایش داده می‌شود.
              </p>
            </div>
          ) : (
            <ol className="space-y-2">
              {logs.map((entry) => {
                const style = LEVEL_STYLES[entry.level];
                return (
                  <li
                    key={entry.id}
                    className={cn("flex items-start gap-3 rounded-2xl border bg-surface-2/40 p-3", style.row)}
                  >
                    <span className="num mt-0.5 shrink-0 text-[11px] text-muted">{formatClock(entry.ts)}</span>
                    <div className="min-w-0 flex-1">
                      <Badge tone={style.tone} className="mb-1">
                        {style.label}
                      </Badge>
                      <p className="break-words text-xs leading-6">{entry.message}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      {status.platform === "android" ? (
        <Card className="p-4 text-[11px] leading-6 text-muted">
          در نسخه اندروید، لاگ کامل سرور (اتصال‌ها، خطاهای پروکسی و رویدادهای Kill Switch) توسط سرویس پیش‌زمینه در همین
          صفحه ثبت می‌شود.
        </Card>
      ) : null}
    </div>
  );
}
