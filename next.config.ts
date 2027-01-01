import type { NextConfig } from "next";

/**
 * Two build targets share one codebase:
 *
 *  - `npm run build`         -> normal Next.js server build (used by the web
 *                               preview, includes the optional /api routes).
 *  - `npm run build:mobile`  -> static export into `out/` for Capacitor.
 *
 * `BUILD_TARGET=mobile` switches on `output: "export"`, which is what the
 * Android WebView bundle consumes (`webDir: "out"`).
 */
const isMobileExport = process.env.BUILD_TARGET === "mobile";

const nextConfig: NextConfig = {
  trailingSlash: true,
  images: { unoptimized: true },
  ...(isMobileExport ? { output: "export" as const } : {}),
};

export default nextConfig;
