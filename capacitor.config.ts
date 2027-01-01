import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ir.vpnshare.app",
  appName: "VpnShare",
  webDir: "out",
  android: {
    // The WebView only loads the bundled static export over the local scheme.
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
