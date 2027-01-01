"use client";

import { motion } from "framer-motion";
import { QrCode, ServerCog, ShieldCheck } from "lucide-react";
import { useSettings } from "@/lib/stores/settings";
import { cn } from "@/lib/utils";

export function ModePicker({ onScanQr }: { onScanQr: () => void }) {
  const mode = useSettings((s) => s.mode);
  const setMode = useSettings((s) => s.setMode);

  const cards = [
    {
      key: "manual" as const,
      title: "پروکسی دستی",
      desc: "به یک پروکسی HTTP یا SOCKS5 که خودتان وارد می‌کنید وصل شوید.",
      icon: ServerCog,
      onClick: () => setMode("manual"),
      active: mode === "manual",
    },
    {
      key: "qr" as const,
      title: "اسکن QR",
      desc: "پروفایل پروکسی بالادستی را با دوربین از QR بخوانید.",
      icon: QrCode,
      onClick: onScanQr,
      active: false,
    },
    {
      key: "shareVpn" as const,
      title: "اشتراک VPN",
      desc: "ترافیک خروجی از VPN فعال گوشی عبور می‌کند؛ بدون نیاز به پروکسی بیرونی.",
      icon: ShieldCheck,
      onClick: () => setMode("shareVpn"),
      active: mode === "shareVpn",
    },
  ];

  return (
    <div role="radiogroup" aria-label="حالت اتصال" className="grid gap-2 sm:grid-cols-3">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <motion.button
            key={card.key}
            type="button"
            role="radio"
            aria-checked={card.active}
            onClick={card.onClick}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, duration: 0.25 }}
            whileTap={{ scale: 0.985 }}
            className={cn(
              "flex flex-col items-start gap-2 rounded-3xl border p-4 text-right transition-all outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
              card.active
                ? "border-accent/60 bg-accent-soft shadow-lg shadow-accent/10"
                : "border-line bg-surface hover:border-accent/40",
            )}
          >
            <span
              className={cn(
                "grid h-10 w-10 place-items-center rounded-2xl",
                card.active ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="text-sm font-bold">{card.title}</span>
            <span className="text-[11px] leading-5 text-muted">{card.desc}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
