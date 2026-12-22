import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.acnevision.mobile',
  appName: 'AcneVision AI',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    // Required for local HTTP API testing from the HTTPS Capacitor WebView.
    allowMixedContent: true,
  },
  ios: {
    contentInset: 'never',
  },
};

export default config;

