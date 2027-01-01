"use client";

import { useEffect } from "react";
import { useSettings } from "@/lib/stores/settings";

/** Applies the persisted theme (light / dark / system) and accent palette. */
export function ThemeSync() {
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);

  useEffect(() => {
    const el = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      el.classList.toggle("dark", theme === "dark" || (theme === "system" && mq.matches));
    };
    apply();
    el.dataset.accent = accent;
    if (theme !== "system") return;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme, accent]);

  return null;
}
