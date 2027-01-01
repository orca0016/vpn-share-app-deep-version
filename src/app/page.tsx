"use client";

import { ShieldAlert } from "lucide-react";
import { ConnectionActions } from "@/components/connection-actions";
import { ModePicker } from "@/components/mode-picker";
import { ProfileList } from "@/components/profile-list";
import { StatusCard } from "@/components/status-card";
import { UpstreamForm } from "@/components/upstream-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useHydrated } from "@/lib/hooks";
import { engineScanQr } from "@/lib/engine";
import { parseQrPayload } from "@/lib/schemas";
import { useRuntime } from "@/lib/stores/runtime";
import { useSettings } from "@/lib/stores/settings";
import { toast } from "sonner";

export default function HomePage() {
  const hydrated = useHydrated();
  const mode = useSettings((s) => s.mode);

  const startQrFlow = async () => {
    useSettings.getState().setMode("manual");
    try {
      const { raw } = await engineScanQr();
      const parsed = parseQrPayload(raw);
      if (parsed.kind !== "upstream") {
        toast.error(parsed.kind === "share" ? "این QR پروفایل کلاینت است، نه پروکسی بالادستی." : parsed.reason);
        return;
      }
      const s = useSettings.getState();
      s.setUpstream({
        protocol: parsed.config.protocol,
        host: parsed.config.host,
        port: parsed.config.port,
        username: parsed.config.username,
        password: parsed.config.password,
      });
      if (parsed.name) s.setProfileName(parsed.name);
      s.saveProfile(parsed.name);
      useRuntime.getState().addLog("success", `پروفایل QR خوانده شد: ${parsed.config.protocol.toUpperCase()} ${parsed.config.host}:${parsed.config.port}`);
      toast.success("پروفایل از QR خوانده و ذخیره شد");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "اسکن QR ناموفق بود");
    }
  };

  if (!hydrated) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-56 animate-pulse rounded-3xl border border-line bg-surface/60" />
        <div className="h-16 animate-pulse rounded-3xl border border-line bg-surface/60" />
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="h-28 animate-pulse rounded-3xl border border-line bg-surface/60" />
          <div className="h-28 animate-pulse rounded-3xl border border-line bg-surface/60" />
          <div className="h-28 animate-pulse rounded-3xl border border-line bg-surface/60" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <StatusCard />
      <ConnectionActions />

      <section aria-labelledby="mode-heading" className="space-y-2 pt-2">
        <h2 id="mode-heading" className="px-1 text-sm font-bold">
          حالت اتصال
        </h2>
        <ModePicker onScanQr={startQrFlow} />
      </section>

      {mode === "manual" ? (
        <UpstreamForm />
      ) : (
        <Card className="animate-rise">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-accent" aria-hidden />
              اشتراک VPN فعال
            </CardTitle>
            <CardDescription>
              وقتی VPN روی گوشی روشن باشد، سرورهای HTTP/SOCKS5 سوکت‌های خروجی خود را با{" "}
              <span className="font-medium text-fg">Network.socketFactory</span> به همان شبکه VPN می‌بندند؛ پس هر کلاینتی
              که از پروکسی یا PAC استفاده کند، ترافیکش از VPN بیرون می‌رود.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-[11px] leading-6 text-muted">
            <p>
              • اگر VPN فعال نباشد، سرور راه‌اندازی نمی‌شود و خطای واضح نمایش داده می‌شود.
            </p>
            <p>
              • اگر VPN شما Split Tunneling دارد، این اپ را از لیست اپ‌های مستثنا خارج کنید؛ در غیر این صورت ترافیک
              پروکسی از VPN عبور نمی‌کند.
            </p>
            <p>
              • Kill Switch: با قطع‌شدن VPN، همه اتصال‌ها فوراً بسته می‌شوند تا ترافیک نشت نکند.
            </p>
            <p>
              • بدون Root نمی‌توان ترافیک هات‌اسپات را مستقیماً داخل VPN فرستاد؛ راه‌حل این اپ «پروکسی مقید به VPN + PAC»
              است.
            </p>
          </CardContent>
        </Card>
      )}

      <ProfileList />
    </div>
  );
}
