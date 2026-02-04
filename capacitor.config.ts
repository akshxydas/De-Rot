import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.akshay.disciplineme',
  appName: 'De-Rot',
  webDir: 'dist',
  /**
   * LocalNotifications plugin config
   *
   * Note: Channel importance, sound, and vibration are ultimately controlled
   * by the Android notification channel itself. We configure sensible defaults
   * here, but the guaranteed sound behaviour for reminders is enforced via
   * an explicit high‑importance channel created in the web layer
   * in `src/lib/notifications.ts`.
   */
  plugins: {
    LocalNotifications: {
      // Use the app icon as the small icon by default – this is safe even if
      // a dedicated status icon is not defined.
      // (If Android resources don’t define this name, Capacitor falls back.)
      smallIcon: 'ic_launcher',
      // Icon tint colour in the status bar.
      iconColor: '#FF6B6B',
      // Let the channel decide the actual sound; keep this as default.
      sound: 'default'
    }
  }
};

export default config;
