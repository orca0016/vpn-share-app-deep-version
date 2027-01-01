#!/usr/bin/env node
/**
 * Builds the static Capacitor bundle.
 *
 * `output: "export"` cannot be combined with dynamic route handlers, so the
 * optional Next.js API (used only by the web preview) is temporarily moved out
 * of the app tree while `next build` runs and restored afterwards.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const stashRoot = path.join(root, ".mobile-export-stash");
const stashDir = path.join(stashRoot, "api");

let stashed = false;

try {
  if (existsSync(apiDir)) {
    mkdirSync(stashRoot, { recursive: true });
    if (existsSync(stashDir)) rmSync(stashDir, { recursive: true, force: true });
    renameSync(apiDir, stashDir);
    stashed = true;
    console.log("• API routes temporarily stashed for the static export");
  }

  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const result = spawnSync(process.execPath, [nextBin, "build"], {
    stdio: "inherit",
    env: { ...process.env, BUILD_TARGET: "mobile" },
  });

  process.exitCode = result.status ?? 1;
} finally {
  try {
    if (stashed && existsSync(stashDir)) {
      if (existsSync(apiDir)) rmSync(apiDir, { recursive: true, force: true });
      mkdirSync(path.dirname(apiDir), { recursive: true });
      renameSync(stashDir, apiDir);
      console.log("• API routes restored");
    }
    if (existsSync(stashRoot)) rmSync(stashRoot, { recursive: true, force: true });
  } catch (error) {
    console.error("Failed to restore API routes:", error);
    process.exitCode = 1;
  }
}
