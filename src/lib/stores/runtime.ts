"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  engineBatteryExemption,
  engineConnectionInfo,
  engineIsBatteryExempt,
  engineStart,
  engineStatus,
  engineStop,
} from "@/lib/engine";
import { useSettings, MAX_LOGS } from "@/lib/stores/settings";
import { EMPTY_STATUS, type EngineStartConfig, type EngineStatus, type LogEntry, type LogLevel } from "@/lib/types";

interface RuntimeState {
  status: EngineStatus;
  logs: LogEntry[];
  busy: boolean;
  batteryExempt: boolean | null;
  refresh: () => Promise<void>;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  addLog: (level: LogLevel, message: string) => void;
  clearLogs: () => void;
  checkBattery: () => Promise<void>;
  requestBattery: () => Promise<void>;
}

/** Maps the native log level strings onto the UI log levels. */
function toLevel(level: string | undefined): LogLevel {
  switch ((level ?? "").toLowerCase()) {
    case "success":
      return "success";
    case "warn":
    case "warning":
      return "warn";
    case "error":
      return "error";
    default:
      return "info";
  }
}

function localId(): string {
  return `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/** Collects human readable configuration problems before we boot the engine. */
export function validateStartConfig(s: ReturnType<typeof useSettings.getState>): string[] {
  const problems: string[] = [];
  const { http, socks, pac } = s.ports;
  for (const [label, port] of [
    ["HTTP", http],
    ["SOCKS5", socks],
    ["PAC", pac],
  ] as const) {
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      problems.push(`پورت ${label} باید بین ۱۰۲۴ تا ۶۵۵۳۵ باشد.`);
    }
  }
  if (new Set([http, socks, pac]).size !== 3) {
    problems.push("پورت‌های HTTP، SOCKS5 و PAC باید سه عدد متفاوت باشند.");
  }
  if (s.auth.enabled) {
    if (!s.auth.username.trim()) problems.push("برای احراز هویت، نام کاربری را وارد کنید.");
    if (!s.auth.password) problems.push("برای احراز هویت، گذرواژه را وارد کنید.");
  }
  if (s.mode === "manual") {
    if (!s.upstream.host.trim()) problems.push("آدرس پروکسی بالادستی را وارد کنید یا QR را اسکن کنید.");
    if (!Number.isInteger(s.upstream.port) || s.upstream.port < 1 || s.upstream.port > 65535) {
      problems.push("پورت پروکسی بالادستی نامعتبر است.");
    }
  }
  if (s.maxConnections < 8 || s.maxConnections > 1024) {
    problems.push("حداکثر اتصال هم‌زمان باید بین ۸ تا ۱۰۲۴ باشد.");
  }
  return problems;
}

function buildStartConfig(s: ReturnType<typeof useSettings.getState>): EngineStartConfig {
  return {
    mode: s.mode,
    upstream: s.mode === "manual" ? { ...s.upstream } : null,
    httpPort: s.ports.http,
    socksPort: s.ports.socks,
    pacPort: s.ports.pac,
    listenIp: s.listenIp.trim(),
    auth: { ...s.auth },
    timeoutSec: s.timeoutSec,
    maxConnections: s.maxConnections,
    lanOnly: s.lanOnly,
    profileName: s.profileName.trim() || "VpnShare",
  };
}

export const useRuntime = create<RuntimeState>()(
  persist(
    (set, get) => ({
      status: { ...EMPTY_STATUS },
      logs: [],
      busy: false,
      batteryExempt: null,

      addLog: (level, message) =>
        set((s) => ({
          logs: [{ id: localId(), ts: Date.now(), level, message }, ...s.logs].slice(0, MAX_LOGS),
        })),

      clearLogs: () => set({ logs: [] }),

      refresh: async () => {
        try {
          const status = await engineStatus();
          const nativeLines = status.nativeLogs ?? [];
          set({ status });
          if (nativeLines.length > 0) {
            const entries: LogEntry[] = nativeLines
              .filter((line) => typeof line.message === "string" && line.message.length > 0)
              .map((line) => ({
                id: localId(),
                ts: Date.now(),
                level: toLevel(line.level),
                message: line.message as string,
              }));
            if (entries.length > 0) {
              set((s) => ({ logs: [...entries.reverse(), ...s.logs].slice(0, MAX_LOGS) }));
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "خطای نامشخص در خواندن وضعیت";
          // Only log once per distinct failure so polling does not flood the log view.
          if (get().status.lastError !== message) {
            set({ status: { ...get().status, running: false, lastError: message } });
            get().addLog("error", `خواندن وضعیت سرور ناموفق بود: ${message}`);
          }
        }
      },

      start: async () => {
        if (get().busy) return;
        const s = useSettings.getState();
        const problems = validateStartConfig(s);
        if (problems.length > 0) {
          for (const p of problems) get().addLog("error", p);
          set({ status: { ...get().status, lastError: problems[0] } });
          return;
        }
        set({ busy: true });
        get().addLog("info", s.mode === "shareVpn" ? "در حال راه‌اندازی سرورهای پروکسی روی شبکه VPN…" : "در حال اتصال به پروکسی بالادستی…");
        try {
          const status = await engineStart(buildStartConfig(s));
          set({ status });
          if (status.running) {
            get().addLog("success", `سرور فعال شد — HTTP ${status.httpPort} · SOCKS5 ${status.socksPort} · PAC ${status.pacPort}`);
            if (status.upstream) {
              get().addLog("info", `ترافیک از پروکسی ${status.upstream.protocol.toUpperCase()} ${status.upstream.host}:${status.upstream.port} عبور می‌کند.`);
            } else {
              get().addLog("info", `سوکت‌های خروجی به شبکه VPN (${status.hotspotIp}) بایند شدند.`);
            }
            if (s.auth.enabled) {
              get().addLog("warn", "احراز هویت فعال است: فایل PAC نمی‌تواند یوزر/پس را حمل کند؛ کلاینت‌ها باید پروکسی را دستی تنظیم کنند.");
            }
          } else {
            get().addLog("error", status.lastError ?? "راه‌اندازی سرور ناموفق بود.");
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "خطای نامشخص";
          set({ status: { ...get().status, running: false, lastError: message } });
          get().addLog("error", `راه‌اندازی ناموفق بود: ${message}`);
        } finally {
          set({ busy: false });
        }
      },

      stop: async () => {
        if (get().busy) return;
        set({ busy: true });
        try {
          const status = await engineStop();
          set({ status });
          get().addLog("info", "سرورهای پروکسی متوقف شدند.");
        } catch (error) {
          const message = error instanceof Error ? error.message : "خطای نامشخص";
          get().addLog("error", `توقف سرور ناموفق بود: ${message}`);
        } finally {
          set({ busy: false });
        }
      },

      checkBattery: async () => {
        try {
          const { granted } = await engineIsBatteryExempt();
          set({ batteryExempt: granted });
        } catch {
          set({ batteryExempt: null });
        }
      },

      requestBattery: async () => {
        try {
          const { granted } = await engineBatteryExemption();
          set({ batteryExempt: granted });
          get().addLog(granted ? "success" : "warn", granted ? "معافیت از بهینه‌سازی باتری فعال شد." : "درخواست معافیت باتری پذیرفته نشد.");
        } catch (error) {
          const message = error instanceof Error ? error.message : "خطای نامشخص";
          get().addLog("warn", `درخواست معافیت باتری ممکن نشد: ${message}`);
        }
      },
    }),
    {
      name: "vpnshare.runtime",
      version: 1,
      partialize: (s) => ({ logs: s.logs }),
    },
  ),
);

/** Reads the live connection info (host/ports/PAC/auth) for QR + sharing. */
export async function loadConnectionInfo() {
  return engineConnectionInfo();
}
