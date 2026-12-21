import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.footballblitz.game',
  appName: 'Football Blitz 2027',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
