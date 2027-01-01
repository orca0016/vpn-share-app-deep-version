"use client";

import QRCode from "qrcode";
import { buildPacUrl } from "@/lib/pac";
import { fa } from "@/lib/format";
import type { ConnectionMode, ShareConnectionInfo } from "@/lib/types";

/** Builds the payload that clients receive via QR / share sheet. */
export function buildShareInfo(params: {
  name: string;
  host: string;
  httpPort: number;
  socksPort: number;
  pacPort: number;
  mode: ConnectionMode;
  authEnabled: boolean;
  username: string;
  password: string;
}): ShareConnectionInfo {
  const info: ShareConnectionInfo = {
    v: 1,
    name: params.name || "VpnShare",
    host: params.host,
    httpPort: params.httpPort,
    socksPort: params.socksPort,
    pacUrl: buildPacUrl(params.host, params.pacPort),
    mode: params.mode,
  };
  if (params.authEnabled && params.username) {
    info.auth = { user: params.username, pass: params.password };
  }
  return info;
}

export function shareJson(info: ShareConnectionInfo): string {
  return JSON.stringify(info, null, 2);
}

/** Human readable, copy/paste friendly profile description. */
export function shareText(info: ShareConnectionInfo): string {
  const lines = [
    `VpnShare — ${info.name}`,
    `HTTP Proxy: ${info.host}:${info.httpPort}`,
    `SOCKS5 Proxy: ${info.host}:${info.socksPort}`,
    `PAC: ${info.pacUrl ?? buildPacUrl(info.host, 8081)}`,
  ];
  if (info.auth) {
    lines.push(`Auth: ${info.auth.user} / ${info.auth.pass}`);
    lines.push("توجه: فایل PAC از احراز هویت پشتیبانی نمی‌کند؛ پروکسی را دستی با نام کاربری و گذرواژه تنظیم کنید.");
  }
  return lines.join("\n");
}

/** Renders a QR PNG as a data URL (always dark-on-light for reliable scanning). */
export async function qrDataUrl(text: string, size = 640): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: size,
    color: { dark: "#000000", light: "#ffffff" },
  });
}

/** Short Persian summary used in toasts. */
export function endpointLabel(info: ShareConnectionInfo): string {
  return `HTTP ${fa(info.host)}:${fa(info.httpPort)} · SOCKS5 ${fa(info.socksPort)}`;
}
