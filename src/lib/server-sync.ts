"use client";

import { isNativeEngine } from "@/lib/engine";
import type { ProxyProfile } from "@/lib/types";

/**
 * Best-effort backup of profiles to the optional Next.js API (PostgreSQL).
 * Inside the Capacitor shell (or when the API is not reachable) every call is a
 * silent no-op — the app is fully functional offline.
 */
const BASE = "/api/profiles";
let availability: boolean | null = null;

async function probe(): Promise<boolean> {
  if (availability !== null) return availability;
  if (isNativeEngine()) {
    availability = false;
    return false;
  }
  try {
    const res = await fetch(BASE, { headers: { accept: "application/json" } });
    const type = res.headers.get("content-type") ?? "";
    availability = res.ok && type.includes("application/json");
  } catch {
    availability = false;
  }
  return availability;
}

export async function pullProfiles(): Promise<ProxyProfile[] | null> {
  if (!(await probe())) return null;
  try {
    const res = await fetch(BASE, { headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const data = (await res.json()) as { profiles?: ProxyProfile[] };
    if (!Array.isArray(data.profiles)) return null;
    return data.profiles.map((p) => ({
      ...p,
      upstream: p.upstream ?? null,
      createdAt: Number(p.createdAt) || Date.now(),
      updatedAt: Number(p.updatedAt) || Date.now(),
    }));
  } catch {
    return null;
  }
}

export async function syncProfiles(list: ProxyProfile[]): Promise<void> {
  if (!(await probe())) return;
  for (const profile of list.slice(0, 20)) {
    try {
      await fetch(BASE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: profile.id,
          name: profile.name,
          mode: profile.mode,
          upstream: profile.upstream,
        }),
      });
    } catch {
      availability = false;
      return;
    }
  }
}

export async function removeProfileOnServer(id: string): Promise<void> {
  if (!(await probe())) return;
  try {
    await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch {
    availability = false;
  }
}
