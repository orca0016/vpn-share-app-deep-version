import { z } from "zod";

const hostRegex = /^[a-zA-Z0-9]([a-zA-Z0-9._:-]*[a-zA-Z0-9])?$/;

export const hostSchema = z
  .string()
  .trim()
  .min(1, "آدرس میزبان را وارد کنید")
  .max(253, "آدرس میزبان طولانی است")
  .regex(hostRegex, "آدرس میزبان نامعتبر است");

export const portSchema = z.number().refine((v) => Number.isInteger(v) && v >= 1 && v <= 65535, {
  message: "پورت باید عددی بین ۱ تا ۶۵۵۳۵ باشد",
});

export const protocolSchema = z.enum(["http", "socks5"]);

/** Manual / QR upstream proxy form. */
export const upstreamFormSchema = z.object({
  name: z.string().trim().max(40, "نام حداکثر ۴۰ نویسه است"),
  protocol: protocolSchema,
  host: hostSchema,
  port: portSchema,
  username: z.string().trim().max(80, "نام کاربری طولانی است"),
  password: z.string().max(120, "گذرواژه طولانی است"),
});
export type UpstreamFormValues = z.infer<typeof upstreamFormSchema>;

/** QR payload for an upstream proxy (`vpnshare-qr` v1). */
export const upstreamQrSchema = z.object({
  v: z.number().optional(),
  name: z.string().max(60).optional(),
  protocol: protocolSchema,
  host: hostSchema,
  port: portSchema,
  username: z.string().max(80).optional(),
  password: z.string().max(120).optional(),
});

/** QR payload that clients receive (host / ports / pac / optional auth). */
export const shareInfoSchema = z.object({
  v: z.number().optional(),
  name: z.string().max(60).optional(),
  host: hostSchema,
  httpPort: portSchema,
  socksPort: portSchema,
  pacUrl: z.string().max(200).optional(),
  mode: z.enum(["manual", "shareVpn"]).optional(),
  auth: z.object({ user: z.string().max(80), pass: z.string().max(120) }).optional(),
});

export type ShareInfoInput = z.infer<typeof shareInfoSchema>;

export const profileNameSchema = z
  .string()
  .trim()
  .min(1, "نام پروفایل را وارد کنید")
  .max(40, "نام حداکثر ۴۰ نویسه");

export type ParsedQr =
  | { kind: "upstream"; name?: string; config: { protocol: "http" | "socks5"; host: string; port: number; username: string; password: string } }
  | { kind: "share"; info: ShareInfoInput }
  | { kind: "invalid"; reason: string };

/**
 * Accepts several QR flavours so profiles created by other tools still work:
 *  - JSON upstream object  { protocol, host, port, username?, password? }
 *  - JSON share object     { host, httpPort, socksPort, pacUrl?, auth? }
 *  - URI strings           http://user:pass@host:8080 | socks5://host:1080
 */
export function parseQrPayload(raw: string): ParsedQr {
  const text = raw.trim();
  if (!text) return { kind: "invalid", reason: "محتوای QR خالی است" };

  const uriMatch = /^(https?|socks5h?|socks):\/\/(?:([^:@/\s]+)(?::([^@/\s]*))?@)?([^:/\s]+)(?::(\d{1,5}))?\/?$/i.exec(text);
  if (uriMatch) {
    const protocol = uriMatch[1].toLowerCase().startsWith("socks") ? "socks5" : "http";
    const candidate = {
      protocol,
      host: uriMatch[4],
      port: uriMatch[5] ? Number(uriMatch[5]) : protocol === "http" ? 8080 : 1080,
      username: uriMatch[2] ?? "",
      password: uriMatch[3] ?? "",
    };
    const parsed = upstreamQrSchema.safeParse({ protocol: candidate.protocol, host: candidate.host, port: candidate.port });
    if (parsed.success) {
      return {
        kind: "upstream",
        config: {
          protocol: candidate.protocol as "http" | "socks5",
          host: candidate.host,
          port: candidate.port,
          username: candidate.username,
          password: candidate.password,
        },
      };
    }
    return { kind: "invalid", reason: "لینک پروکسی نامعتبر است" };
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { kind: "invalid", reason: "محتوای QR نه JSON معتبر است و نه لینک پروکسی" };
  }
  if (typeof data !== "object" || data === null) {
    return { kind: "invalid", reason: "ساختار JSON نامعتبر است" };
  }

  const obj = data as Record<string, unknown>;

  if (obj.protocol !== undefined || obj.port !== undefined || obj.upstreamPort !== undefined) {
    const parsed = upstreamQrSchema.safeParse({
      v: typeof obj.v === "number" ? obj.v : undefined,
      name: typeof obj.name === "string" ? obj.name : typeof obj.profileName === "string" ? obj.profileName : undefined,
      protocol: String(obj.protocol ?? "").toLowerCase() === "socks5" ? "socks5" : String(obj.protocol ?? "").toLowerCase() === "http" ? "http" : obj.protocol,
      host: obj.host,
      port: typeof obj.port === "string" ? Number(obj.port) : obj.port ?? obj.upstreamPort,
      username: typeof obj.username === "string" ? obj.username : typeof obj.user === "string" ? obj.user : undefined,
      password: typeof obj.password === "string" ? obj.password : typeof obj.pass === "string" ? obj.pass : undefined,
    });
    if (parsed.success) {
      return {
        kind: "upstream",
        name: parsed.data.name,
        config: {
          protocol: parsed.data.protocol,
          host: parsed.data.host,
          port: parsed.data.port,
          username: parsed.data.username ?? "",
          password: parsed.data.password ?? "",
        },
      };
    }
    return { kind: "invalid", reason: parsed.error.issues[0]?.message ?? "پروفایل پروکسی بالادستی نامعتبر است" };
  }

  const share = shareInfoSchema.safeParse({
    v: typeof obj.v === "number" ? obj.v : undefined,
    name: obj.name,
    host: obj.host,
    httpPort: typeof obj.httpPort === "string" ? Number(obj.httpPort) : obj.httpPort,
    socksPort: typeof obj.socksPort === "string" ? Number(obj.socksPort) : obj.socksPort,
    pacUrl: typeof obj.pacUrl === "string" ? obj.pacUrl : undefined,
    mode: obj.mode === "manual" || obj.mode === "shareVpn" ? obj.mode : undefined,
    auth: typeof obj.auth === "object" && obj.auth !== null ? (obj.auth as { user: string; pass: string }) : undefined,
  });
  if (share.success) return { kind: "share", info: share.data };

  return { kind: "invalid", reason: share.error.issues[0]?.message ?? "محتوای QR شناسایی نشد" };
}
