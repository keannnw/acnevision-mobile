import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.acnevision.mobile',
  appName: 'AcneVision AI',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    // Off for releases (API must be HTTPS). For local HTTP API testing run: CAP_ALLOW_HTTP=true npx cap sync android
    allowMixedContent: process.env.CAP_ALLOW_HTTP === 'true',
  },
  ios: {
    contentInset: 'never',
  },
};

export default config;

