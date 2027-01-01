"use client";

/* eslint-disable @next/next/no-img-element */

import { Check, Copy, Info, LoaderCircle, QrCode as QrIcon, RefreshCw, Share2, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { engineShareProfile } from "@/lib/engine";
import { fa, formatPort } from "@/lib/format";
import { useHydrated } from "@/lib/hooks";
import { buildPacScript } from "@/lib/pac";
import { buildShareInfo, qrDataUrl, shareJson, shareText } from "@/lib/share";
import { useRuntime } from "@/lib/stores/runtime";
import { useSettings } from "@/lib/stores/settings";

export default function QrPage() {
  const hydrated = useHydrated();
  const status = useRuntime((s) => s.status);
  const profileName = useSettings((s) => s.profileName);
  const mode = useSettings((s) => s.mode);
  const auth = useSettings((s) => s.auth);
  const ports = useSettings((s) => s.ports);

  const [image, setImage] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const info = buildShareInfo({
    name: profileName,
    host: status.hotspotIp || "192.168.43.1",
    httpPort: status.running ? status.httpPort : ports.http,
    socksPort: status.running ? status.socksPort : ports.socks,
    pacPort: status.running ? status.pacPort : ports.pac,
    mode,
    authEnabled: auth.enabled,
    username: auth.username,
    password: auth.password,
  });
  const json = shareJson(info);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const url = await qrDataUrl(json, 720);
        if (!cancelled) setImage(url);
      } catch {
        if (!cancelled) setImage(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [json]);

  const copy = useCallback(async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
      toast.success("کپی شد");
    } catch {
      toast.error("کپی ممکن نشد");
    }
  }, []);

  const share = async () => {
    setSharing(true);
    try {
      await engineShareProfile({ text: `${shareText(info)}\n\n${json}`, imageDataUrl: image ?? undefined, fileName: "vpnshare-profile" });
      toast.success("پروفایل به اشتراک گذاشته شد");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "اشتراک‌گذاری ناموفق بود");
    } finally {
      setSharing(false);
    }
  };

  if (!hydrated) {
    return <div className="h-80 animate-pulse rounded-3xl border border-line bg-surface/60" aria-busy="true" />;
  }

  const pacUrl = info.pacUrl ?? "";
  const pacScript = buildPacScript(info.host, info.httpPort, info.socksPort);

  return (
    <div className="space-y-3">
      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrIcon className="h-4 w-4 text-accent" aria-hidden />
            پروفایل اتصال کلاینت‌ها
          </CardTitle>
          <CardDescription>
            این QR را با کلاینت‌ها به اشتراک بگذارید یا آدرس‌ها را دستی در تنظیمات پروکسی سیستم وارد کنید.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid place-items-center gap-3">
            <div className="rounded-3xl bg-white p-3 shadow-lg shadow-black/10 ring-1 ring-black/5">
              {image ? (
                <img src={image} alt={`QR پروفایل ${info.name}`} className="h-56 w-56" width={224} height={224} />
              ) : (
                <div className="grid h-56 w-56 place-items-center text-slate-400">
                  <RefreshCw className="h-6 w-6 animate-spin" aria-hidden />
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge tone={status.running ? "success" : "muted"}>{status.running ? "سرور فعال" : "سرور متوقف"}</Badge>
              <Badge tone="accent">{mode === "shareVpn" ? "اشتراک VPN" : "پروکسی بالادستی"}</Badge>
              <Badge tone={auth.enabled ? "warn" : "muted"}>{auth.enabled ? "با احراز هویت" : "بدون احراز هویت"}</Badge>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-surface-2/50 p-3">
              <p className="text-[11px] text-muted">HTTP Proxy</p>
              <p className="num mt-1 text-sm font-bold">
                {fa(info.host)}:{formatPort(info.httpPort)}
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/50 p-3">
              <p className="text-[11px] text-muted">SOCKS5 Proxy</p>
              <p className="num mt-1 text-sm font-bold">
                {fa(info.host)}:{formatPort(info.socksPort)}
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/50 p-3">
              <p className="text-[11px] text-muted">PAC URL</p>
              <p className="num mt-1 truncate text-sm font-bold" title={pacUrl}>
                {fa(pacUrl)}
              </p>
            </div>
          </div>

          {auth.enabled ? (
            <div className="flex items-start gap-2 rounded-2xl border border-warn/30 bg-warn/10 p-3 text-[11px] leading-6 text-warn">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                احراز هویت فعال است. فایل PAC استاندارد نمی‌تواند نام کاربری/گذرواژه را حمل کند، پس کلاینت‌ها باید پروکسی را
                دستی با همین اطلاعات وارد کنند. برای استفاده از PAC، احراز هویت را خاموش کنید یا فقط به شبکه محلی محدود
                بمانید.
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button className="h-12 flex-1" onClick={share} disabled={sharing}>
              {sharing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />}
              اشتراک‌گذاری QR و متن
            </Button>
            <Button variant="secondary" className="h-12 flex-1" onClick={() => copy("pac", pacUrl)}>
              {copied === "pac" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              کپی لینک PAC
            </Button>
            <Button variant="outline" className="h-12" onClick={() => copy("json", json)}>
              {copied === "json" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              کپی JSON
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle>تنظیم پروکسی روی کلاینت‌ها</CardTitle>
          <CardDescription>هر دستگاه متصل به همان شبکه (هات‌اسپات یا Wi-Fi) می‌تواند از این آدرس‌ها استفاده کند.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-[11px] leading-6 text-muted">
          <p>
            <span className="font-bold text-fg">ویندوز:</span> Settings → Network &amp; Internet → Proxy → Manual proxy setup
            → آدرس {fa(info.host)} و پورت {formatPort(info.httpPort)} (یا Use setup script با لینک PAC).
          </p>
          <p>
            <span className="font-bold text-fg">لینوکس / مک:</span> در GNOME: Network → Proxy → Manual. برای PAC آدرس{" "}
            <span className="num">{fa(pacUrl)}</span> را در Automatic proxy configuration وارد کنید. در ترمینال هم
            می‌توانید <span className="num">export https_proxy=http://{info.host}:{info.httpPort}</span> را اجرا کنید.
          </p>
          <p>
            <span className="font-bold text-fg">اندروید:</span> Wi-Fi → Modify network → Advanced → Proxy → Manual، سپس
            آدرس و پورت را وارد کنید.
          </p>
          <p className="flex items-start gap-2 rounded-2xl border border-line bg-surface-2/50 p-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>
              فقط آدرس‌های خصوصی (مثل <span className="num">192.168.x.x</span>) پذیرفته می‌شوند؛ اتصال از IP عمومی رد
              می‌شود تا پروکسی هرگز روی اینترنت باز نشود.
            </span>
          </p>
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle>فایل PAC تولیدشده</CardTitle>
          <CardDescription>
            سرور PAC روی پورت {formatPort(status.running ? status.pacPort : ports.pac)} مسیر{" "}
            <span className="num">/proxy.pac</span>{" "}
            را با MIME نوع <span className="num">application/x-ns-proxy-autoconfig</span> ارائه می‌دهد.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <pre
            dir="ltr"
            className="num max-h-64 overflow-auto rounded-2xl border border-line bg-surface-2/60 p-3 text-left text-[11px] leading-5"
          >
            {pacScript}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
