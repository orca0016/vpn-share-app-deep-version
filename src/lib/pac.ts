/** PAC (proxy auto-config) helpers — mirrored 1:1 by PacServer.kt on Android. */

export const PAC_MIME = "application/x-ns-proxy-autoconfig";
export const PAC_PATH = "/proxy.pac";

export function buildPacUrl(host: string, pacPort: number): string {
  return `http://${host}:${pacPort}${PAC_PATH}`;
}

/**
 * Standard PAC cannot carry credentials, therefore the generated file is only
 * meaningful for unauthenticated proxy access on the local network.
 */
export function buildPacScript(host: string, httpPort: number, socksPort: number): string {
  return `// VpnShare PAC — generated on device
// Clients on the same LAN use this to reach the phone's local proxy.
// NOTE: PAC cannot carry a username/password. If proxy auth is enabled,
// configure the proxy manually in the OS settings instead of using this file.
function FindProxyForURL(url, host) {
  if (
    isPlainHostName(host) ||
    shExpMatch(host, "*.local") ||
    isInNet(host, "192.168.0.0", "255.255.0.0") ||
    isInNet(host, "10.0.0.0", "255.0.0.0") ||
    isInNet(host, "172.16.0.0", "255.240.0.0") ||
    shExpMatch(host, "127.0.0.1") ||
    shExpMatch(host, "localhost")
  ) {
    return "DIRECT";
  }
  return "SOCKS5 ${host}:${socksPort}; HTTP ${host}:${httpPort}; DIRECT";
}
`;
}

const PRIVATE_V4 = [
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^127\./,
  /^169\.254\./,
];

/** True for RFC1918 / loopback / link-local IPv4 literals. */
export function isPrivateIpv4(ip: string): boolean {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false;
  const parts = ip.split(".").map(Number);
  if (parts.some((p) => p < 0 || p > 255)) return false;
  return PRIVATE_V4.some((re) => re.test(ip));
}

/** Prefer the classic Android hotspot gateways, then any private address. */
export function pickHotspotIp(candidates: string[]): string {
  const preferred = ["192.168.43.1", "192.168.42.129", "192.168.42.1", "192.168.49.1"];
  for (const ip of preferred) {
    if (candidates.includes(ip)) return ip;
  }
  const wifiStyle = candidates.find((ip) => /^192\.168\.(4[3-9]|5\d)\./.test(ip));
  if (wifiStyle) return wifiStyle;
  return candidates.find(isPrivateIpv4) ?? "127.0.0.1";
}
