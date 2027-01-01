/** Shared domain types. The JSON field names mirror the Kotlin plugin payloads. */

export type UpstreamProtocol = "http" | "socks5";

/** Upstream proxy the phone will relay through (manual or QR scanned). */
export interface UpstreamConfig {
  protocol: UpstreamProtocol;
  host: string;
  port: number;
  username: string;
  password: string;
}

/** How the phone reaches the internet. */
export type ConnectionMode = "manual" | "shareVpn";

export type EnginePlatform = "android" | "web";

/** Payload encoded in the QR code that clients scan / receive. */
export interface ShareConnectionInfo {
  v: number;
  name: string;
  host: string;
  httpPort: number;
  socksPort: number;
  pacUrl: string;
  auth?: { user: string; pass: string };
  mode?: ConnectionMode;
}

export interface ProxyProfile {
  id: string;
  name: string;
  mode: ConnectionMode;
  upstream: UpstreamConfig | null;
  createdAt: number;
  updatedAt: number;
}

export type LogLevel = "info" | "success" | "warn" | "error";

export interface LogEntry {
  id: string;
  ts: number;
  level: LogLevel;
  message: string;
}

export interface NativeLogLine {
  level?: string;
  message?: string;
}

export interface EngineStatus {
  running: boolean;
  platform: EnginePlatform;
  mode: ConnectionMode;
  vpnActive: boolean;
  hotspotIp: string;
  localIps: string[];
  httpPort: number;
  socksPort: number;
  pacPort: number;
  activeConnections: number;
  totalConnections: number;
  requests: number;
  bytesUp: number;
  bytesDown: number;
  startedAt: number | null;
  authRequired: boolean;
  killSwitchTripped: boolean;
  lastError: string | null;
  upstream: UpstreamConfig | null;
  /** Log lines produced by the Kotlin engine, drained on every status poll. */
  nativeLogs?: NativeLogLine[];
}

/** Everything the native engine needs to boot. */
export interface EngineStartConfig {
  mode: ConnectionMode;
  upstream: UpstreamConfig | null;
  httpPort: number;
  socksPort: number;
  pacPort: number;
  listenIp: string;
  auth: { enabled: boolean; username: string; password: string };
  timeoutSec: number;
  maxConnections: number;
  lanOnly: boolean;
  profileName: string;
}

export const DEFAULT_PORTS = { http: 8080, socks: 1080, pac: 8081 } as const;

export const EMPTY_STATUS: EngineStatus = {
  running: false,
  platform: "web",
  mode: "shareVpn",
  vpnActive: false,
  hotspotIp: "192.168.43.1",
  localIps: [],
  httpPort: DEFAULT_PORTS.http,
  socksPort: DEFAULT_PORTS.socks,
  pacPort: DEFAULT_PORTS.pac,
  activeConnections: 0,
  totalConnections: 0,
  requests: 0,
  bytesUp: 0,
  bytesDown: 0,
  startedAt: null,
  authRequired: false,
  killSwitchTripped: false,
  lastError: null,
  upstream: null,
};
