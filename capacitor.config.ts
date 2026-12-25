import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.acnevision.mobile',
  appName: 'AcneVision AI',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    // Required while the API runs on a laptop over plain HTTP (LAN). Set to false once the API is served over HTTPS.
    allowMixedContent: true,
  },
  ios: {
    contentInset: 'never',
  },
};

export default config;

