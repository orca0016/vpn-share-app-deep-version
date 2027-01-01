import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  EMPTY_STATUS,
  type ConnectionMode,
  type EngineStartConfig,
  type EngineStatus,
  type ShareConnectionInfo,
} from "@/lib/types";

/** Shape of the custom Capacitor plugin implemented in VpnSharePlugin.kt. */
export interface VpnShareNativePlugin {
  start(options: Record<string, unknown>): Promise<EngineStatus>;
  stop(): Promise<EngineStatus>;
  status(): Promise<EngineStatus>;
  getConnectionInfo(): Promise<ShareConnectionInfo>;
  scanQr(): Promise<{ raw: string }>;
  shareProfile(options: { text?: string; imageDataUrl?: string; fileName?: string; mimeType?: string }): Promise<void>;
  requestBatteryExemption(): Promise<{ granted: boolean }>;
  isIgnoringBatteryOptimizations(): Promise<{ granted: boolean }>;
}

let plugin: VpnShareNativePlugin | null = null;

function getPlugin(): VpnShareNativePlugin {
  if (!plugin) plugin = registerPlugin<VpnShareNativePlugin>("VpnSharePlugin");
  return plugin;
}

/** True only inside the Android Capacitor shell. */
export function isNativeEngine(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Browser fallback engine (preview only)                                     */
/* -------------------------------------------------------------------------- */

interface MockState {
  running: boolean;
  mode: ConnectionMode;
  vpnActive: boolean;
  killSwitchTripped: boolean;
  lastError: string | null;
  startedAt: number | null;
  httpPort: number;
  socksPort: number;
  pacPort: number;
  authRequired: boolean;
  upstream: EngineStartConfig["upstream"];
  requests: number;
  bytesUp: number;
  bytesDown: number;
  totalConnections: number;
  activeConnections: number;
  tick: number;
}

const mock: MockState = {
  running: false,
  mode: "shareVpn",
  vpnActive: true,
  killSwitchTripped: false,
  lastError: null,
  startedAt: null,
  httpPort: EMPTY_STATUS.httpPort,
  socksPort: EMPTY_STATUS.socksPort,
  pacPort: EMPTY_STATUS.pacPort,
  authRequired: false,
  upstream: null,
  requests: 0,
  bytesUp: 0,
  bytesDown: 0,
  totalConnections: 0,
  activeConnections: 0,
  tick: 0,
};

function mockStatus(): EngineStatus {
  return {
    ...EMPTY_STATUS,
    platform: "web",
    running: mock.running,
    mode: mock.mode,
    vpnActive: mock.vpnActive,
    hotspotIp: "192.168.43.1",
    localIps: ["192.168.43.1", "127.0.0.1"],
    httpPort: mock.httpPort,
    socksPort: mock.socksPort,
    pacPort: mock.pacPort,
    activeConnections: mock.activeConnections,
    totalConnections: mock.totalConnections,
    requests: mock.requests,
    bytesUp: mock.bytesUp,
    bytesDown: mock.bytesDown,
    startedAt: mock.startedAt,
    authRequired: mock.authRequired,
    killSwitchTripped: mock.killSwitchTripped,
    lastError: mock.lastError,
    upstream: mock.upstream,
  };
}

/** Preview helper: simulate loosing the VPN to exercise the kill switch. */
export function webMockSetVpn(active: boolean): EngineStatus {
  mock.vpnActive = active;
  if (!active && mock.running && mock.mode === "shareVpn") {
    mock.running = false;
    mock.killSwitchTripped = true;
    mock.activeConnections = 0;
    mock.lastError = "Kill Switch: VPN قطع شد و سرورهای پروکسی بسته شدند.";
  }
  return mockStatus();
}

/* -------------------------------------------------------------------------- */
/* Public engine API                                                          */
/* -------------------------------------------------------------------------- */

function toNativePayload(config: EngineStartConfig): Record<string, unknown> {
  return {
    mode: config.mode,
    profileName: config.profileName,
    httpPort: config.httpPort,
    socksPort: config.socksPort,
    pacPort: config.pacPort,
    listenIp: config.listenIp,
    timeoutSec: config.timeoutSec,
    maxConnections: config.maxConnections,
    lanOnly: config.lanOnly,
    authEnabled: config.auth.enabled,
    authUsername: config.auth.username,
    authPassword: config.auth.password,
    upstreamProtocol: config.upstream?.protocol ?? "",
    upstreamHost: config.upstream?.host ?? "",
    upstreamPort: config.upstream?.port ?? 0,
    upstreamUsername: config.upstream?.username ?? "",
    upstreamPassword: config.upstream?.password ?? "",
  };
}

export async function engineStart(config: EngineStartConfig): Promise<EngineStatus> {
  if (isNativeEngine()) {
    return normalizeStatus(await getPlugin().start(toNativePayload(config)));
  }
  mock.mode = config.mode;
  mock.httpPort = config.httpPort;
  mock.socksPort = config.socksPort;
  mock.pacPort = config.pacPort;
  mock.authRequired = config.auth.enabled;
  mock.upstream = config.upstream;
  mock.requests = 0;
  mock.bytesUp = 0;
  mock.bytesDown = 0;
  mock.totalConnections = 0;
  mock.activeConnections = 0;
  mock.tick = 0;
  mock.lastError = null;
  mock.killSwitchTripped = false;

  if (config.mode === "shareVpn" && !mock.vpnActive) {
    mock.running = false;
    mock.lastError = "هیچ VPN فعالی پیدا نشد. ابتدا VPN را روشن کنید.";
    return mockStatus();
  }
  if (config.mode === "manual" && !config.upstream?.host) {
    mock.running = false;
    mock.lastError = "آدرس پروکسی بالادستی تنظیم نشده است.";
    return mockStatus();
  }
  mock.running = true;
  mock.startedAt = Date.now();
  mock.activeConnections = 2;
  return mockStatus();
}

export async function engineStop(): Promise<EngineStatus> {
  if (isNativeEngine()) {
    return normalizeStatus(await getPlugin().stop());
  }
  mock.running = false;
  mock.startedAt = null;
  mock.activeConnections = 0;
  return mockStatus();
}

export async function engineStatus(): Promise<EngineStatus> {
  if (isNativeEngine()) {
    return normalizeStatus(await getPlugin().status());
  }
  if (mock.running) {
    mock.tick += 1;
    const step = (mock.tick % 7) + 1;
    mock.requests += step * 3;
    mock.bytesUp += step * 4200;
    mock.bytesDown += step * 61_500;
    mock.totalConnections += step > 5 ? 1 : 0;
    mock.activeConnections = 1 + (mock.tick % 4);
  }
  return mockStatus();
}

export async function engineConnectionInfo(): Promise<{ status: EngineStatus; info: ShareConnectionInfo }> {
  if (isNativeEngine()) {
    const [status, info] = await Promise.all([getPlugin().status(), getPlugin().getConnectionInfo()]);
    return { status: normalizeStatus(status), info };
  }
  const status = mockStatus();
  const info: ShareConnectionInfo = {
    v: 1,
    name: "VpnShare (پیش‌نمایش)",
    host: status.hotspotIp,
    httpPort: status.httpPort,
    socksPort: status.socksPort,
    pacUrl: `http://${status.hotspotIp}:${status.pacPort}/proxy.pac`,
    mode: status.mode,
  };
  return { status, info };
}

export async function engineScanQr(): Promise<{ raw: string }> {
  if (!isNativeEngine()) {
    throw new Error("اسکن دوربین فقط در اپ اندروید فعال است؛ از گزینه «چسباندن محتوای QR» استفاده کنید.");
  }
  return getPlugin().scanQr();
}

export async function engineShareProfile(payload: {
  text: string;
  imageDataUrl?: string;
  fileName?: string;
}): Promise<void> {
  if (isNativeEngine()) {
    await getPlugin().shareProfile({
      text: payload.text,
      imageDataUrl: payload.imageDataUrl,
      fileName: payload.fileName ?? "vpnshare-profile",
      mimeType: "image/png",
    });
    return;
  }
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : undefined;
  if (nav?.share) {
    try {
      await nav.share({ title: "VpnShare", text: payload.text });
      return;
    } catch {
      /* user cancelled — fall through to clipboard */
    }
  }
  await navigator.clipboard.writeText(payload.text);
}

export async function engineBatteryExemption(): Promise<{ granted: boolean }> {
  if (isNativeEngine()) return getPlugin().requestBatteryExemption();
  return { granted: false };
}

export async function engineIsBatteryExempt(): Promise<{ granted: boolean }> {
  if (isNativeEngine()) return getPlugin().isIgnoringBatteryOptimizations();
  return { granted: true };
}

function normalizeStatus(raw: Partial<EngineStatus> | undefined | null): EngineStatus {
  const base = { ...EMPTY_STATUS };
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    platform: "android",
    localIps: Array.isArray(raw.localIps) ? raw.localIps : [],
    upstream: raw.upstream ?? null,
  };
}
