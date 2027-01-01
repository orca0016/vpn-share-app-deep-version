"use client";

import { Check, CloudCog, FolderOpen, Globe2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fa } from "@/lib/format";
import { pullProfiles, removeProfileOnServer, syncProfiles } from "@/lib/server-sync";
import { useRuntime } from "@/lib/stores/runtime";
import { useSettings } from "@/lib/stores/settings";

export function ProfileList() {
  const profiles = useSettings((s) => s.profiles);
  const applyProfile = useSettings((s) => s.applyProfile);
  const deleteProfile = useSettings((s) => s.deleteProfile);
  const hydrateProfiles = useSettings((s) => s.hydrateProfiles);
  const addLog = useRuntime((s) => s.addLog);
  const [serverBacked, setServerBacked] = useState(false);

  // Pull the optional server side backup once, adopt it when the device is empty.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const remote = await pullProfiles();
      if (cancelled || !remote) return;
      if (remote.length > 0) setServerBacked(true);
      if (useSettings.getState().profiles.length === 0 && remote.length > 0) {
        hydrateProfiles(remote);
        addLog("info", `${remote.length} پروفایل از سرور محلی بازیابی شد.`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addLog, hydrateProfiles]);

  const signature = useMemo(() => profiles.map((p) => `${p.id}:${p.updatedAt}`).join(","), [profiles]);

  // Push changes (best effort, silently skipped when there is no API).
  useEffect(() => {
    if (profiles.length === 0) return;
    void syncProfiles(profiles).then(() => setServerBacked(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return (
    <Card className="animate-rise">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-accent" aria-hidden />
          پروفایل‌های ذخیره‌شده
          {serverBacked ? (
            <Badge tone="accent" className="ms-auto">
              <CloudCog className="h-3 w-3" aria-hidden />
              همگام با سرور
            </Badge>
          ) : null}
        </CardTitle>
        <CardDescription>پروفایل‌ها روی همین دستگاه ذخیره می‌شوند و بدون اینترنت هم در دسترس‌اند.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {profiles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-5 text-center">
            <p className="text-xs leading-6 text-muted">
              هنوز پروفایلی ذخیره نکرده‌اید. در بخش «پروکسی بالادستی» اطلاعات را وارد کنید و «ذخیره و اعمال» را بزنید، یا
              یک QR را اسکن کنید.
            </p>
          </div>
        ) : null}

        {profiles.map((profile) => (
          <div
            key={profile.id}
            className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface-2/50 p-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-bold">{profile.name}</span>
                <Badge tone={profile.mode === "shareVpn" ? "success" : "accent"}>
                  {profile.mode === "shareVpn" ? "VPN" : "پروکسی"}
                </Badge>
              </div>
              <p className="num mt-1 flex items-center gap-1 text-[11px] text-muted">
                <Globe2 className="h-3 w-3" aria-hidden />
                {profile.upstream?.host
                  ? `${profile.upstream.protocol.toUpperCase()} ${profile.upstream.host}:${fa(profile.upstream.port)}`
                  : "بدون پروکسی بالادستی"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const ok = applyProfile(profile.id);
                  if (ok) {
                    toast.success(`پروفایل «${profile.name}» اعمال شد`);
                    addLog("info", `پروفایل «${profile.name}» اعمال شد.`);
                  }
                }}
              >
                <Check className="h-3.5 w-3.5" aria-hidden />
                اعمال
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`حذف پروفایل ${profile.name}`}
                onClick={() => {
                  deleteProfile(profile.id);
                  void removeProfileOnServer(profile.id);
                  toast.success("پروفایل حذف شد");
                  addLog("info", `پروفایل «${profile.name}» حذف شد.`);
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
