"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardPaste, LoaderCircle, Save, ScanLine, ServerCog, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { engineScanQr } from "@/lib/engine";
import { parseQrPayload, upstreamFormSchema, type UpstreamFormValues } from "@/lib/schemas";
import { useRuntime } from "@/lib/stores/runtime";
import { useSettings } from "@/lib/stores/settings";

export function UpstreamForm() {
  const upstream = useSettings((s) => s.upstream);
  const profileName = useSettings((s) => s.profileName);
  const setUpstream = useSettings((s) => s.setUpstream);
  const setProfileName = useSettings((s) => s.setProfileName);
  const saveProfile = useSettings((s) => s.saveProfile);
  const addLog = useRuntime((s) => s.addLog);

  const [showPaste, setShowPaste] = useState(false);
  const [pasteValue, setPasteValue] = useState("");
  const [scanning, setScanning] = useState(false);

  const storeSignature = useMemo(
    () => [profileName, upstream.protocol, upstream.host, upstream.port, upstream.username, upstream.password].join("|"),
    [profileName, upstream],
  );

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<UpstreamFormValues>({
    resolver: zodResolver(upstreamFormSchema),
    defaultValues: {
      name: profileName,
      protocol: upstream.protocol,
      host: upstream.host,
      port: upstream.port,
      username: upstream.username,
      password: upstream.password,
    },
  });

  // Keep the form in sync when a profile is applied or a QR code is scanned.
  useEffect(() => {
    reset({
      name: useSettings.getState().profileName,
      protocol: useSettings.getState().upstream.protocol,
      host: useSettings.getState().upstream.host,
      port: useSettings.getState().upstream.port,
      username: useSettings.getState().upstream.username,
      password: useSettings.getState().upstream.password,
    });
  }, [reset, storeSignature]);

  const protocol = useWatch({ control, name: "protocol" }) ?? "http";

  const applyRaw = (raw: string) => {
    const parsed = parseQrPayload(raw);
    if (parsed.kind === "upstream") {
      const next = {
        protocol: parsed.config.protocol,
        host: parsed.config.host,
        port: parsed.config.port,
        username: parsed.config.username,
        password: parsed.config.password,
      };
      setUpstream(next);
      if (parsed.name) setProfileName(parsed.name);
      reset({ name: parsed.name ?? useSettings.getState().profileName, ...next });
      toast.success(`پروفایل ${next.protocol.toUpperCase()} ${next.host}:${next.port} بارگذاری شد`);
      addLog("success", `پروفایل پروکسی بالادستی از QR خوانده شد: ${next.protocol.toUpperCase()} ${next.host}:${next.port}`);
      setShowPaste(false);
      setPasteValue("");
      return;
    }
    if (parsed.kind === "share") {
      toast.warning("این QR یک «پروفایل کلاینت» است، نه پروکسی بالادستی. آن را به دستگاه‌های دیگر بدهید.");
      addLog("warn", "QR اسکن‌شده مربوط به پروفایل کلاینت بود، نه پروکسی بالادستی.");
      return;
    }
    toast.error(parsed.reason);
    addLog("error", `خواندن QR ناموفق بود: ${parsed.reason}`);
  };

  const scan = async () => {
    setScanning(true);
    try {
      const { raw } = await engineScanQr();
      applyRaw(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : "اسکن QR ناموفق بود";
      toast.error(message);
      setShowPaste(true);
    } finally {
      setScanning(false);
    }
  };

  const onSubmit = (values: UpstreamFormValues) => {
    const name = values.name.trim() || "پروفایل پروکسی";
    setUpstream({
      protocol: values.protocol,
      host: values.host.trim(),
      port: values.port,
      username: values.username.trim(),
      password: values.password,
    });
    setProfileName(name);
    const profile = saveProfile(name);
    addLog("info", `پروفایل «${profile.name}» ذخیره شد (${values.protocol.toUpperCase()} ${values.host}:${values.port}).`);
    toast.success("پروفایل ذخیره و اعمال شد");
  };

  return (
    <Card className="animate-rise">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ServerCog className="h-4 w-4 text-accent" aria-hidden />
          پروکسی بالادستی
        </CardTitle>
        <CardDescription>
          اپ به این پروکسی وصل می‌شود و آن را به‌صورت HTTP و SOCKS5 روی شبکه محلی به کلاینت‌ها ارائه می‌دهد.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="upstream-name">نام پروفایل</Label>
              <Input id="upstream-name" placeholder="مثلاً پروکسی خانه" autoComplete="off" {...register("name")} />
              <FieldError message={errors.name?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>پروتکل پروکسی</Label>
              <Segmented
                ariaLabel="پروتکل پروکسی بالادستی"
                value={protocol}
                onChange={(value) => setValue("protocol", value, { shouldValidate: true })}
                options={[
                  { value: "http", label: "HTTP" },
                  { value: "socks5", label: "SOCKS5" },
                ]}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
            <div className="space-y-1.5">
              <Label htmlFor="upstream-host">آدرس هاست یا IP</Label>
              <Input
                id="upstream-host"
                dir="ltr"
                className="num text-left"
                placeholder="proxy.example.com"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                {...register("host")}
              />
              <FieldError message={errors.host?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="upstream-port">پورت</Label>
              <Input
                id="upstream-port"
                type="number"
                inputMode="numeric"
                dir="ltr"
                className="num text-left"
                placeholder="8080"
                {...register("port", { valueAsNumber: true })}
              />
              <FieldError message={errors.port?.message} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="upstream-user">نام کاربری (اختیاری)</Label>
              <Input id="upstream-user" dir="ltr" className="text-left" autoComplete="off" spellCheck={false} {...register("username")} />
              <FieldError message={errors.username?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="upstream-pass">گذرواژه (اختیاری)</Label>
              <Input id="upstream-pass" type="password" dir="ltr" className="text-left" autoComplete="off" {...register("password")} />
              <FieldError message={errors.password?.message} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-12 flex-1" disabled={isSubmitting}>
              {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
              ذخیره و اعمال
            </Button>
            <Button type="button" variant="secondary" className="h-12 flex-1" onClick={scan} disabled={scanning}>
              {scanning ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <ScanLine className="h-4 w-4" aria-hidden />}
              اسکن QR با دوربین
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-12"
              onClick={() => setShowPaste((v) => !v)}
              aria-expanded={showPaste}
            >
              {showPaste ? <X className="h-4 w-4" aria-hidden /> : <ClipboardPaste className="h-4 w-4" aria-hidden />}
              چسباندن محتوا
            </Button>
          </div>
        </form>

        {showPaste ? (
          <div className="space-y-2 rounded-2xl border border-line bg-surface-2/40 p-3">
            <Label htmlFor="qr-paste">محتوای QR یا لینک پروکسی را اینجا بچسبانید</Label>
            <Textarea
              id="qr-paste"
              rows={3}
              dir="ltr"
              className="num text-left text-xs"
              placeholder='{"v":1,"protocol":"socks5","host":"1.2.3.4","port":1080}'
              value={pasteValue}
              onChange={(event) => setPasteValue(event.target.value)}
            />
            <Button type="button" size="sm" onClick={() => applyRaw(pasteValue)} disabled={!pasteValue.trim()}>
              پردازش و پر کردن فرم
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
