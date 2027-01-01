import { desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import type { ProxyProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

const upstreamSchema = z.object({
  protocol: z.enum(["http", "socks5"]),
  host: z.string().min(1).max(253),
  port: z.number().int().min(1).max(65535),
  username: z.string().max(80).optional().default(""),
  password: z.string().max(120).optional().default(""),
});

const profileSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  mode: z.enum(["manual", "shareVpn"]),
  upstream: upstreamSchema.nullable().optional(),
});

export async function GET() {
  try {
    const rows = await db.select().from(profiles).orderBy(desc(profiles.updatedAt)).limit(50);
    const data: ProxyProfile[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      mode: row.mode === "shareVpn" ? "shareVpn" : "manual",
      upstream: row.upstream ?? null,
      createdAt: new Date(row.createdAt).getTime(),
      updatedAt: new Date(row.updatedAt).getTime(),
    }));
    return Response.json({ profiles: data });
  } catch {
    return Response.json({ profiles: [] }, { status: 200 });
  }
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: "invalid payload", issues: parsed.error.issues }, { status: 422 });
  }

  const { id, name, mode, upstream } = parsed.data;
  try {
    await db
      .insert(profiles)
      .values({ id, name, mode, upstream: upstream ?? null })
      .onConflictDoUpdate({
        target: profiles.id,
        set: { name, mode, upstream: upstream ?? null, updatedAt: new Date() },
      });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "database unavailable" }, { status: 503 });
  }
}
