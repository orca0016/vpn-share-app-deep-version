"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRuntime } from "@/lib/stores/runtime";

const subscribe = () => () => {};

/**
 * False during the static prerender / hydration pass, true afterwards.
 * Implemented with useSyncExternalStore so it never triggers an extra render
 * pass (and never causes hydration mismatches for persisted Zustand state).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/**
 * Polls the engine. Faster while the proxy servers are running so connection
 * counters and the kill switch state stay fresh.
 */
export function useEnginePolling(): void {
  const running = useRuntime((s) => s.status.running);
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      void useRuntime.getState().refresh();
    };
    const id = window.setInterval(tick, running ? 1200 : 5000);
    tick();
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [running]);
}
