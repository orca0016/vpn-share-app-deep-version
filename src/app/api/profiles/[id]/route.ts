import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id) return Response.json({ error: "missing id" }, { status: 400 });
  try {
    await db.delete(profiles).where(eq(profiles.id, id));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "database unavailable" }, { status: 503 });
  }
}
