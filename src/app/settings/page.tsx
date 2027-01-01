"use client";

import { BatteryCharging, Eye, EyeOff, Gauge, Info, Lock, Palette, PlugZap, SlidersHorizontal, Wifi } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { fa, formatPort } from "@/lib/format";
import { useHydrated } from "@/lib/hooks";
import { isNativeEngine } from "@/lib/engine";
import { useRuntime } from "@/lib/stores/runtime";
import { ACCENT_OPTIONS, type AccentId, type ThemeMode, useSettings } from "@/lib/stores/settings";

function parsePort(raw: string): number {
  const value = Number.parseInt(raw.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(value) ? value : 0;
}

export default function SettingsPage() {
  const hydrated = useHydrated();
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const ports = useSettings((s) => s.ports);
  const auth = useSettings((s) => s.auth);
  const timeoutSec = useSettings((s) => s.timeoutSec);
  const maxConnections = useSettings((s) => s.maxConnections);
  const listenIp = useSettings((s) => s.listenIp);
  const showSecrets = useSettings((s) => s.showSecrets);
  const batteryExempt = useRuntime((s) => s.batteryExempt);

  const setTheme = useSettings((s) => s.setTheme);
  const setAccent = useSettings((s) => s.setAccent);
  const setPorts = useSettings((s) => s.setPorts);
  const setAuth = useSettings((s) => s.setAuth);
  const setLimits = useSettings((s) => s.setLimits);
  const setListenIp = useSettings((s) => s.setListenIp);
  const setShowSecrets = useSettings((s) => s.setShowSecrets);
  const checkBattery = useRuntime((s) => s.checkBattery);
  const requestBattery = useRuntime((s) => s.requestBattery);

  useEffect(() => {
    void checkBattery();
  }, [checkBattery]);

  if (!hydrated) {
    return <div className="h-96 animate-pulse rounded-3xl border border-line bg-surface/60" aria-busy="true" />;
  }

  const portsCollide = new Set([ports.http, ports.socks, ports.pac]).size !== 3;

  return (
    <div className="space-y-3">
      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-accent" aria-hidden />
            ظاهر برنامه
          </CardTitle>
          <CardDescription>تم و رنگ اصلی روی همه صفحه‌ها اعمال و روی دستگاه ذخیره می‌شود.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>تم</Label>
            <Segmented<ThemeMode>
              ariaLabel="انتخاب تم"
              value={theme}
              onChange={setTheme}
              options={[
                { value: "light", label: "روشن" },
                { value: "dark", label: "تیره" },
                { value: "system", label: "سیستم" },
              ]}
            />
          </div>

          <div className="space-y-2">
            <Label>رنگ اصلی</Label>
            <div role="radiogroup" aria-label="رنگ اصلی" className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((option) => {
                const active = accent === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={option.label}
                    onClick={() => setAccent(option.id as AccentId)}
                    className={`flex h-11 items-center gap-2 rounded-2xl border px-3 text-xs font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                      active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface-2/50 text-muted hover:text-fg"
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full ring-2 ring-white/30"
                      style={{ backgroundColor: option.swatch }}
                      aria-hidden
                    />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PlugZap className="h-4 w-4 text-accent" aria-hidden />
            پورت‌های سرور محلی
          </CardTitle>
          <CardDescription>
            سرورها روی شبکه محلی گوش داده می‌شوند. پورت‌های زیر ۱۰۲۴ توصیه نمی‌شوند و هر سه باید متفاوت باشند.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="port-http">HTTP Proxy</Label>
              <Input
                id="port-http"
                type="number"
                inputMode="numeric"
                dir="ltr"
                className="num text-left"
                value={ports.http || ""}
                onChange={(event) => setPorts({ http: parsePort(event.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="port-socks">SOCKS5 Proxy</Label>
              <Input
                id="port-socks"
                type="number"
                inputMode="numeric"
                dir="ltr"
                className="num text-left"
                value={ports.socks || ""}
                onChange={(event) => setPorts({ socks: parsePort(event.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="port-pac">PAC Server</Label>
              <Input
                id="port-pac"
                type="number"
                inputMode="numeric"
                dir="ltr"
                className="num text-left"
                value={ports.pac || ""}
                onChange={(event) => setPorts({ pac: parsePort(event.target.value) })}
              />
            </div>
          </div>
          {portsCollide ? (
            <p role="alert" className="rounded-2xl border border-danger/35 bg-danger/10 p-3 text-[11px] text-danger">
              پورت‌ها باید متفاوت باشند؛ در غیر این صورت سرور راه‌اندازی نمی‌شود.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-accent" aria-hidden />
            امنیت پروکسی
          </CardTitle>
          <CardDescription>
            بدون احراز هویت، هر کسی در همان شبکه محلی می‌تواند از پروکسی استفاده کند. برای هات‌اسپات عمومی احراز هویت را
            روشن کنید.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/40 p-3">
            <div>
              <p className="text-sm font-medium">احراز هویت پروکسی</p>
              <p className="text-[11px] text-muted">نام کاربری و گذرواژه برای HTTP Proxy و SOCKS5.</p>
            </div>
            <Switch
              aria-label="فعال‌سازی احراز هویت"
              checked={auth.enabled}
              onCheckedChange={(checked) => setAuth({ enabled: checked })}
            />
          </div>

          {auth.enabled ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="auth-user">نام کاربری</Label>
                <Input
                  id="auth-user"
                  dir="ltr"
                  className="text-left"
                  autoComplete="off"
                  spellCheck={false}
                  value={auth.username}
                  onChange={(event) => setAuth({ username: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auth-pass">گذرواژه</Label>
                <div className="flex gap-2">
                  <Input
                    id="auth-pass"
                    type={showSecrets ? "text" : "password"}
                    dir="ltr"
                    className="text-left"
                    autoComplete="off"
                    value={auth.password}
                    onChange={(event) => setAuth({ password: event.target.value })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={showSecrets ? "پنهان کردن گذرواژه" : "نمایش گذرواژه"}
                    onClick={() => setShowSecrets(!showSecrets)}
                  >
                    {showSecrets ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/40 p-3">
            <div>
              <p className="text-sm font-medium">فقط شبکه محلی (اجباری)</p>
              <p className="text-[11px] leading-6 text-muted">
                اتصال از آدرس‌های عمومی در خود سرور (Kotlin) همیشه رد می‌شود؛ فقط IP خصوصی و loopback پذیرفته می‌شوند.
                این محدودیت قابل خاموش کردن نیست تا پروکسی هرگز روی اینترنت باز نشود.
              </p>
            </div>
            <Switch aria-label="محدود کردن به شبکه محلی" checked disabled />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="listen-ip">IP گوش‌دادن (اختیاری)</Label>
            <Input
              id="listen-ip"
              dir="ltr"
              className="num text-left"
              placeholder="خالی = انتخاب خودکار IP هات‌اسپات"
              autoComplete="off"
              spellCheck={false}
              value={listenIp}
              onChange={(event) => setListenIp(event.target.value)}
            />
            <p className="text-[11px] leading-6 text-muted">
              اگر خالی بماند، اپ IP خصوصی مناسب (مثلاً <span className="num">192.168.43.1</span>) را از لیست اینترفیس‌ها
              انتخاب می‌کند و روی آن گوش می‌دهد.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden />
            محدودیت‌ها و زمان‌بندی
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="max-conn">حداکثر اتصال هم‌زمان</Label>
            <Input
              id="max-conn"
              type="number"
              inputMode="numeric"
              dir="ltr"
              className="num text-left"
              value={maxConnections || ""}
              onChange={(event) => setLimits({ maxConnections: parsePort(event.target.value) })}
            />
            <p className="text-[11px] text-muted">پیشنهاد: {fa(256)} اتصال برای هات‌اسپات خانگی.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="timeout">مهلت اتصال (ثانیه)</Label>
            <Input
              id="timeout"
              type="number"
              inputMode="numeric"
              dir="ltr"
              className="num text-left"
              value={timeoutSec || ""}
              onChange={(event) => setLimits({ timeoutSec: parsePort(event.target.value) })}
            />
            <p className="text-[11px] text-muted">مهلت برقراری اتصال به مقصد یا پروکسی بالادستی.</p>
          </div>
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BatteryCharging className="h-4 w-4 text-accent" aria-hidden />
            پایداری در پس‌زمینه
          </CardTitle>
          <CardDescription>
            اندروید ممکن است سرویس پیش‌زمینه را برای صرفه‌جویی باتری متوقف کند. با معافیت باتری، سرور در پس‌زمینه پایدار
            می‌ماند.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Badge tone={batteryExempt ? "success" : "warn"}>
            {batteryExempt === null ? "نامشخص" : batteryExempt ? "معافیت فعال است" : "معافیت غیرفعال است"}
          </Badge>
          <Button
            variant="secondary"
            className="h-11"
            onClick={async () => {
              await requestBattery();
              toast.success("درخواست معافیت باتری ارسال شد");
            }}
          >
            درخواست معافیت از بهینه‌سازی باتری
          </Button>
          {!isNativeEngine() ? (
            <p className="text-[11px] leading-6 text-muted">این گزینه فقط در اپ اندروید اثر دارد.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="animate-rise">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-accent" aria-hidden />
            محدودیت‌هایی که باید بدانید
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-[11px] leading-6 text-muted">
          <p className="flex items-start gap-2">
            <Gauge className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>
              بدون Root نمی‌توان ترافیک دستگاه‌های هات‌اسپات را مستقیماً داخل VPN فرستاد؛ راه‌حل این اپ «پروکسی محلی مقید به
              VPN» است، بنابراین کلاینت‌ها باید پروکسی سیستم یا PAC را فعال کنند.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>فایل PAC استاندارد از احراز هویت پشتیبانی نمی‌کند؛ با فعال بودن Auth، پروکسی را دستی تنظیم کنید.</span>
          </p>
          <p className="flex items-start gap-2">
            <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>
              اگر VPN شما Split Tunneling دارد، این اپ را از فهرست مستثنی‌ها خارج کنید، وگرنه ترافیک پروکسی از VPN عبور
              نمی‌کند. پورت‌های فعلی: HTTP {formatPort(ports.http)} · SOCKS5 {formatPort(ports.socks)} · PAC{" "}
              {formatPort(ports.pac)}
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
