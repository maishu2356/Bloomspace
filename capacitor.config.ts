import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bloomspace.app',
  appName: 'BloomSpace',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#dfeaf0',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_launcher',
      iconColor: '#e87fa5',
    },
  },
};

export default config;
