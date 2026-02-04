package com.akshay.disciplineme;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

/**
 * Custom Application class to create notification channel on app startup.
 * 
 * This ensures the high-importance notification channel exists BEFORE any
 * notifications are scheduled, which is critical for sound to work when
 * the app is closed, backgrounded, or the device is locked.
 * 
 * The channel is created with:
 * - Importance.HIGH (ensures heads-up + sound)
 * - Default notification sound
 * - Vibration enabled
 * 
 * Channel ID must match: 'disciplineme-reminders' (used in web layer)
 */
public class MainApplication extends Application {
    
    /**
     * Notification channel ID - MUST match the channel ID used in
     * src/lib/notifications.ts (ANDROID_REMINDER_CHANNEL_ID)
     */
    public static final String REMINDER_CHANNEL_ID = "disciplineme-reminders";
    
    @Override
    public void onCreate() {
        super.onCreate();
        
        // Create notification channel on app startup
        // This MUST happen before any notifications are scheduled
        createNotificationChannel();
    }
    
    /**
     * Creates a high-importance Android notification channel for reminders.
     * 
     * This is a one-time system-level operation. Once created, Android
     * stores the channel settings. Users can modify these in system settings,
     * but the channel will always exist with these defaults.
     * 
     * IMPORTANT: Channel creation only works on Android 8.0 (API 26) and above.
     * For older versions, channels are ignored but notifications still work.
     */
    private void createNotificationChannel() {
        // Notification channels are only required for Android 8.0 (API 26) and above
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager notificationManager = getSystemService(NotificationManager.class);
            
            if (notificationManager == null) {
                return;
            }
            
            // Check if channel already exists with correct settings
            NotificationChannel existingChannel = notificationManager.getNotificationChannel(REMINDER_CHANNEL_ID);
            if (existingChannel != null) {
                // Channel already exists - check if it has correct importance
                // Note: Once a channel is created, importance can't be changed programmatically
                // If wrong importance, we must delete and recreate
                if (existingChannel.getImportance() == NotificationManager.IMPORTANCE_HIGH) {
                    // Channel exists with correct HIGH importance, nothing to do
                    return;
                } else {
                    // Channel exists but has wrong importance - delete it so we can recreate below
                    notificationManager.deleteNotificationChannel(REMINDER_CHANNEL_ID);
                }
            }
            
            // Get default notification sound URI
            Uri defaultSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            
            // Configure audio attributes for the notification sound
            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build();
            
            // Create the notification channel with HIGH importance
            NotificationChannel channel = new NotificationChannel(
                    REMINDER_CHANNEL_ID,
                    "DisciplineMe Reminders", // User-visible channel name
                    NotificationManager.IMPORTANCE_HIGH // HIGH = heads-up + sound + vibration
            );
            
            // Configure channel settings
            channel.setDescription("Task and routine reminder notifications");
            channel.setSound(defaultSoundUri, audioAttributes); // Use default notification sound
            channel.enableVibration(true); // Enable vibration
            channel.setShowBadge(true); // Show badge on app icon
            
            // Create the channel
            // This is a one-time operation - Android stores the channel settings
            notificationManager.createNotificationChannel(channel);
        }
    }
}
