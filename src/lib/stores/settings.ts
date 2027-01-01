"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_PORTS, type ConnectionMode, type ProxyProfile, type UpstreamConfig } from "@/lib/types";

export type ThemeMode = "light" | "dark" | "system";

export const ACCENT_OPTIONS = [
  { id: "violet", label: "بنفش", swatch: "#7c3aed" },
  { id: "blue", label: "آبی", swatch: "#2563eb" },
  { id: "emerald", label: "زمردی", swatch: "#0f9d76" },
  { id: "rose", label: "سرخابی", swatch: "#e11d48" },
  { id: "amber", label: "کهربایی", swatch: "#d97706" },
  { id: "cyan", label: "فیروزه‌ای", swatch: "#0891b2" },
] as const;

export type AccentId = (typeof ACCENT_OPTIONS)[number]["id"];

export const MAX_LOGS = 200;

export interface SettingsState {
  theme: ThemeMode;
  accent: AccentId;
  mode: ConnectionMode;
  profileName: string;
  ports: { http: number; socks: number; pac: number };
  auth: { enabled: boolean; username: string; password: string };
  timeoutSec: number;
  maxConnections: number;
  lanOnly: boolean;
  listenIp: string;
  upstream: UpstreamConfig;
  profiles: ProxyProfile[];
  showSecrets: boolean;

  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentId) => void;
  setMode: (mode: ConnectionMode) => void;
  setProfileName: (name: string) => void;
  setPorts: (patch: Partial<SettingsState["ports"]>) => void;
  setAuth: (patch: Partial<SettingsState["auth"]>) => void;
  setLimits: (patch: { timeoutSec?: number; maxConnections?: number }) => void;
  setLanOnly: (lanOnly: boolean) => void;
  setListenIp: (listenIp: string) => void;
  setShowSecrets: (show: boolean) => void;
  setUpstream: (patch: Partial<UpstreamConfig>) => void;
  saveProfile: (name?: string) => ProxyProfile;
  applyProfile: (id: string) => boolean;
  deleteProfile: (id: string) => void;
  renameProfile: (id: string, name: string) => void;
  hydrateProfiles: (profiles: ProxyProfile[]) => void;
}

export const DEFAULT_UPSTREAM: UpstreamConfig = {
  protocol: "http",
  host: "",
  port: 8080,
  username: "",
  password: "",
};

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      theme: "system",
      accent: "violet",
      mode: "shareVpn",
      profileName: "اشتراک‌گذاری VPN",
      ports: { ...DEFAULT_PORTS },
      auth: { enabled: false, username: "", password: "" },
      timeoutSec: 30,
      maxConnections: 256,
      lanOnly: true,
      listenIp: "",
      upstream: { ...DEFAULT_UPSTREAM },
      profiles: [],
      showSecrets: false,

      setTheme: (theme) => set({ theme }),
      setAccent: (accent) => set({ accent }),
      setMode: (mode) => set({ mode }),
      setProfileName: (profileName) => set({ profileName }),
      setPorts: (patch) => set((s) => ({ ports: { ...s.ports, ...patch } })),
      setAuth: (patch) => set((s) => ({ auth: { ...s.auth, ...patch } })),
      setLimits: (patch) =>
        set((s) => ({
          timeoutSec: patch.timeoutSec ?? s.timeoutSec,
          maxConnections: patch.maxConnections ?? s.maxConnections,
        })),
      setLanOnly: (lanOnly) => set({ lanOnly }),
      setListenIp: (listenIp) => set({ listenIp }),
      setShowSecrets: (showSecrets) => set({ showSecrets }),
      setUpstream: (patch) => set((s) => ({ upstream: { ...s.upstream, ...patch } })),

      saveProfile: (name) => {
        const s = get();
        const label = (name ?? s.profileName).trim() || `پروفایل ${s.profiles.length + 1}`;
        const now = Date.now();
        const existing = s.profiles.find(
          (p) => p.name === label && p.mode === s.mode && p.upstream?.host === s.upstream.host && p.upstream?.port === s.upstream.port,
        );
        if (existing) {
          const updated: ProxyProfile = { ...existing, name: label, mode: s.mode, upstream: { ...s.upstream }, updatedAt: now };
          set({ profiles: s.profiles.map((p) => (p.id === existing.id ? updated : p)) });
          return updated;
        }
        const profile: ProxyProfile = {
          id: `p_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name: label,
          mode: s.mode,
          upstream: { ...s.upstream },
          createdAt: now,
          updatedAt: now,
        };
        set({ profiles: [profile, ...s.profiles].slice(0, 50) });
        return profile;
      },

      applyProfile: (id) => {
        const profile = get().profiles.find((p) => p.id === id);
        if (!profile) return false;
        set({
          mode: profile.mode,
          profileName: profile.name,
          upstream: profile.upstream ? { ...profile.upstream } : get().upstream,
        });
        return true;
      },

      deleteProfile: (id) => set((s) => ({ profiles: s.profiles.filter((p) => p.id !== id) })),

      renameProfile: (id, name) =>
        set((s) => ({
          profiles: s.profiles.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name, updatedAt: Date.now() } : p)),
        })),

      hydrateProfiles: (profiles) => set({ profiles }),
    }),
    {
      name: "vpnshare.settings",
      version: 1,
      partialize: (s) => ({
        theme: s.theme,
        accent: s.accent,
        mode: s.mode,
        profileName: s.profileName,
        ports: s.ports,
        auth: s.auth,
        timeoutSec: s.timeoutSec,
        maxConnections: s.maxConnections,
        lanOnly: s.lanOnly,
        listenIp: s.listenIp,
        upstream: s.upstream,
        profiles: s.profiles,
      }),
    },
  ),
);
