"use client";

import { AlertTriangle, ArrowDownUp, Clock, Globe2, Info, Link2, MonitorSmartphone, ShieldCheck, ShieldOff, Wifi } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { webMockSetVpn } from "@/lib/engine";
import { fa, formatBytes, formatDuration, formatPort } from "@/lib/format";
import { useRuntime } from "@/lib/stores/runtime";
import { cn } from "@/lib/utils";

function StatTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2/50 p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-muted">
        {icon}
        {label}
      </div>
      <div className="num mt-1.5 text-sm font-bold">{value}</div>
      {hint ? <div className="mt-0.5 text-[10px] text-muted">{hint}</div> : null}
    </div>
  );
}

export function StatusCard() {
  const status = useRuntime((s) => s.status);
  const addLog = useRuntime((s) => s.addLog);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const uptime = status.running && status.startedAt ? now - status.startedAt : 0;
  const isWeb = status.platform === "web";
  const noVpn = status.mode === "shareVpn" && !status.vpnActive && !status.running;

  return (
    <div className="space-y-3">
      <Card className="animate-rise overflow-hidden p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "grid h-14 w-14 place-items-center rounded-2xl transition-colors",
                status.vpnActive ? "bg-success/12 text-success" : "bg-surface-2 text-muted",
              )}
            >
              {status.vpnActive ? <ShieldCheck className="h-7 w-7" aria-hidden /> : <ShieldOff className="h-7 w-7" aria-hidden />}
            </span>
            <div>
              <p className="text-xs text-muted">وضعیت VPN گوشی</p>
              <p className="text-lg font-bold leading-7">
                {status.vpnActive ? "VPN فعال است" : "VPN فعالی نیست"}
              </p>
              <p className="text-[11px] text-muted">
                {status.running ? `سرور روی ${status.hotspotIp} در حال اجراست` : "سرور پروکسی متوقف است"}
              </p>
            </div>
          </div>

          <Badge tone={status.running ? "success" : status.vpnActive ? "accent" : "muted"}>
            {status.running ? "Running" : "Stopped"}
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="IP میزبان" value={fa(status.hotspotIp)} icon={<Wifi className="h-3.5 w-3.5" aria-hidden />} />
          <StatTile label="HTTP" value={formatPort(status.httpPort)} hint="CONNECT + Forward" icon={<Globe2 className="h-3.5 w-3.5" aria-hidden />} />
          <StatTile label="SOCKS5" value={formatPort(status.socksPort)} hint="CONNECT" icon={<Link2 className="h-3.5 w-3.5" aria-hidden />} />
          <StatTile label="PAC" value={formatPort(status.pacPort)} hint="/proxy.pac" icon={<MonitorSmartphone className="h-3.5 w-3.5" aria-hidden />} />
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="اتصال‌های فعال" value={fa(status.activeConnections)} />
          <StatTile label="کل اتصال‌ها" value={fa(status.totalConnections)} />
          <StatTile
            label="مصرف داده"
            value={`${formatBytes(status.bytesDown)} ↓`}
            hint={`${formatBytes(status.bytesUp)} ↑`}
            icon={<ArrowDownUp className="h-3.5 w-3.5" aria-hidden />}
          />
          <StatTile label="مدت فعالیت" value={formatDuration(uptime)} icon={<Clock className="h-3.5 w-3.5" aria-hidden />} />
        </div>

        {status.authRequired ? (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-warn/30 bg-warn/10 p-3 text-[11px] leading-6 text-warn">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              احراز هویت فعال است؛ کلاینت‌ها باید نام کاربری و گذرواژه را در تنظیمات پروکسی سیستم وارد کنند. فایل PAC
              نمی‌تواند اطلاعات ورود را حمل کند.
            </span>
          </div>
        ) : null}

        {status.killSwitchTripped ? (
          <div
            role="alert"
            className="mt-3 rounded-2xl border border-danger/35 bg-danger/10 p-3 text-[11px] leading-6 text-danger"
          >
            <p className="font-bold">Kill Switch فعال شد</p>
            <p>{status.lastError ?? "اتصال VPN قطع شد و سرورهای پروکسی برای جلوگیری از نشت ترافیک بسته شدند."}</p>
            <p className="mt-1 text-muted">
              VPN را دوباره وصل کنید و سپس سرور را از نو روشن کنید. اگر split tunneling فعال باشد، اپ را از آن خارج کنید.
            </p>
          </div>
        ) : null}

        {status.lastError && !status.killSwitchTripped ? (
          <div role="alert" className="mt-3 rounded-2xl border border-danger/35 bg-danger/10 p-3 text-[11px] leading-6 text-danger">
            {status.lastError}
          </div>
        ) : null}

        {noVpn ? (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-warn/30 bg-warn/10 p-3 text-[11px] leading-6 text-warn">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              برای حالت «اشتراک VPN» ابتدا یک VPN روی گوشی روشن کنید. بدون Root نمی‌توان ترافیک هات‌اسپات را مستقیماً داخل
              VPN فرستاد؛ این اپ به‌جای آن پروکسی محلی مقید به VPN ارائه می‌دهد.
            </span>
          </div>
        ) : null}
      </Card>

      {isWeb ? (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <span className="flex items-start gap-2 text-[11px] leading-6 text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            پیش‌نمایش مرورگر: موتور پروکسی شبیه‌سازی می‌شود. برای اجرای واقعی، اپ اندروید ساخته‌شده با Capacitor را نصب
            کنید.
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const next = webMockSetVpn(!status.vpnActive);
                if (!next.vpnActive && status.running) {
                  addLog("error", "Kill Switch: VPN قطع شد — سرورها بسته شدند.");
                  toast.error("Kill Switch فعال شد");
                } else {
                  toast.success(next.vpnActive ? "VPN شبیه‌سازی‌شده وصل شد" : "VPN شبیه‌سازی‌شده قطع شد");
                }
                void useRuntime.getState().refresh();
              }}
            >
              {status.vpnActive ? "شبیه‌سازی قطع VPN" : "شبیه‌سازی اتصال VPN"}
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
