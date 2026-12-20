import type { CapacitorConfig } from '@capacitor/core';

// Android 12+ requires <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
// and <uses-permission android:name="android.permission.RECORD_AUDIO" /> in AndroidManifest.xml.
const config: CapacitorConfig = {
  appId: 'app.khatma.tajweedreader',
  appName: 'Wird & Tilawa',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_mosque',
      iconColor: '#0D6B53',
    },
  },
};

export default config;
