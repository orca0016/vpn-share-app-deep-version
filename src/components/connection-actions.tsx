"use client";

import { motion } from "framer-motion";
import { LoaderCircle, Power, QrCode as QrIcon, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { engineShareProfile } from "@/lib/engine";
import { buildShareInfo, qrDataUrl, shareJson, shareText } from "@/lib/share";
import { useRuntime } from "@/lib/stores/runtime";
import { useSettings } from "@/lib/stores/settings";

export function ConnectionActions() {
  const [sharing, setSharing] = useState(false);
  const running = useRuntime((s) => s.status.running);
  const busy = useRuntime((s) => s.busy);
  const status = useRuntime((s) => s.status);

  const toggle = async () => {
    const runtime = useRuntime.getState();
    if (running) {
      await runtime.stop();
      toast.success("سرورها متوقف شدند");
      return;
    }
    await runtime.start();
    const next = useRuntime.getState().status;
    if (next.running) {
      toast.success("سرور پروکسی فعال شد");
    } else {
      toast.error(next.lastError ?? "راه‌اندازی ناموفق بود");
    }
  };

  const share = async () => {
    setSharing(true);
    try {
      const s = useSettings.getState();
      const info = buildShareInfo({
        name: s.profileName,
        host: status.hotspotIp || "192.168.43.1",
        httpPort: status.httpPort,
        socksPort: status.socksPort,
        pacPort: status.pacPort,
        mode: s.mode,
        authEnabled: s.auth.enabled,
        username: s.auth.username,
        password: s.auth.password,
      });
      const json = shareJson(info);
      const image = await qrDataUrl(json);
      await engineShareProfile({ text: `${shareText(info)}\n\n${json}`, imageDataUrl: image, fileName: "vpnshare-profile" });
      toast.success("پروفایل به اشتراک گذاشته شد");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "اشتراک‌گذاری ناموفق بود");
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="space-y-3">
      <motion.div whileTap={{ scale: 0.985 }} className="relative">
        <Button
          size="lg"
          variant={running ? "danger" : "default"}
          onClick={toggle}
          disabled={busy}
          aria-busy={busy}
          aria-pressed={running}
          className={`h-16 w-full rounded-3xl text-base font-bold ${running ? "" : "animate-pulse-ring"}`}
        >
          {busy ? (
            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden />
          ) : (
            <Power className="h-5 w-5" aria-hidden />
          )}
          {running ? "توقف سرور پروکسی" : "راه‌اندازی سرور پروکسی"}
        </Button>
      </motion.div>

      <div className="flex gap-2">
        <Button asChild variant="secondary" className="h-12 flex-1">
          <Link href="/qr/">
            <QrIcon className="h-4 w-4" aria-hidden />
            نمایش QR و PAC
          </Link>
        </Button>
        <Button variant="outline" className="h-12 flex-1" onClick={share} disabled={sharing}>
          {sharing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />}
          اشتراک‌گذاری
        </Button>
      </div>
    </div>
  );
}
