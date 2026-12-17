import type { CapacitorConfig } from "@capacitor/cli";

// Native Android shell around the same web app. The APK is built by
// .github/workflows/android.yml; the web build in dist/ is bundled inside it.
const config: CapacitorConfig = {
  appId: "app.efscore.analyze",
  appName: "eFScore",
  webDir: "dist",
  android: { allowMixedContent: false },
};

export default config;
