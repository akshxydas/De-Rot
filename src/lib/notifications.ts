// Notification and alarm service for tasks and routines

import { Task, Routine, getTasks, getRoutines, getProfile, getRandomToxicMessage } from './storage';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';

let audioContext: AudioContext | null = null;
let notificationPermission: NotificationPermission = 'default';
let checkInterval: ReturnType<typeof setInterval> | null = null;
let currentAudio: HTMLAudioElement | null = null;
let isCapacitor = Capacitor.isNativePlatform();

/**
 * Android notification channel used for ALL task and routine reminders.
 *
 * By explicitly creating this channel with IMPORTANCE_HIGH and default sound,
 * Android is forced to treat reminders as high‑priority alerts that always
 * play sound + vibrate, even when the app is backgrounded, closed, or the
 * device is locked.
 *
 * IMPORTANT: All LocalNotifications.schedule calls below MUST use this id.
 */
const ANDROID_REMINDER_CHANNEL_ID = 'disciplineme-reminders';

// Snooze tracking
const snoozeCount: Map<string, number> = new Map();
const snoozedUntil: Map<string, number> = new Map();

// Custom alarm sounds storage key
const CUSTOM_SOUNDS_KEY = 'custom-alarm-sounds';

export interface CustomSounds {
  task?: string; // Base64 audio data
  routine?: string;
}

// Get custom sounds from localStorage
export function getCustomSounds(): CustomSounds {
  try {
    const stored = localStorage.getItem(CUSTOM_SOUNDS_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

// Save custom sound
export function saveCustomSound(type: 'task' | 'routine', audioData: string): void {
  const sounds = getCustomSounds();
  sounds[type] = audioData;
  localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(sounds));
}

// Remove custom sound
export function removeCustomSound(type: 'task' | 'routine'): void {
  const sounds = getCustomSounds();
  delete sounds[type];
  localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(sounds));
}

// Service worker registration (for web fallback)
let serviceWorkerRegistration: ServiceWorkerRegistration | null = null;

// Initialize notification system
export async function initNotifications(): Promise<boolean> {
  if (isCapacitor) {
    // Use Capacitor Local Notifications for native platforms
    try {
      // Request permission
      const permissionResult = await LocalNotifications.requestPermissions();
      const granted = permissionResult.display === 'granted';
      
      if (granted) {
        /**
         * Create a dedicated high‑importance Android channel for reminders.
         *
         * This is the critical piece that makes sound work reliably on Android:
         * - importance: 4 (IMPORTANCE_HIGH) ensures heads‑up + sound
         * - sound: 'default' uses the system default notification sound
         * - vibration: true enables vibration for this channel
         *
         * Channel creation is safe to call repeatedly – Android treats it as
         * an idempotent operation keyed by `id`.
         */
        try {
          await LocalNotifications.createChannel({
            id: ANDROID_REMINDER_CHANNEL_ID,
            name: 'DisciplineMe Reminders',
            description: 'Task and routine reminder notifications',
            // 4 === NotificationManager.IMPORTANCE_HIGH
            importance: 4,
            sound: 'default',
            vibration: true,
          });
        } catch (channelError) {
          console.error('Error creating Android notification channel:', channelError);
        }
        
        // Set up notification action handlers
        LocalNotifications.addListener('localNotificationActionPerformed', async (actionResult) => {
          const notification = actionResult.notification;
          const actionId = actionResult.actionId;
          const data = notification.extra || {};
          const notificationId = data.notificationId || String(notification.id);
          
          if (actionId === 'snooze') {
            await handleSnooze(notificationId, 5);
          } else if (actionId === 'dismiss') {
            await dismissNotification(notificationId);
          }
        });
        
        // Set up notification received handler (when app is in foreground)
        LocalNotifications.addListener('localNotificationReceived', (notification) => {
          const data = notification.extra || {};
          const notificationId = data.notificationId || String(notification.id);
          const type = data.type || 'task';
          
          // Play sound when notification is received
          playAlarmSound(type);
          
          // Add to active notifications
          addActiveNotification({
            id: notificationId,
            title: notification.title || 'Reminder',
            body: notification.body || '',
            type: type as 'task' | 'routine',
            snoozeCount: getSnoozeCount(notificationId)
          });
        });
        
        // Schedule all future notifications
        await scheduleAllNotifications();
        
        // Start periodic rescheduling to catch any new tasks/routines
        startReminderChecker();
        
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error initializing Capacitor notifications:', error);
      return false;
    }
  } else {
    // Web fallback
    if ('Notification' in window) {
      notificationPermission = await Notification.requestPermission();
    }
    
    if ('serviceWorker' in navigator) {
      try {
        serviceWorkerRegistration = await navigator.serviceWorker.register('/sw.js');
        console.log('Service worker registered successfully');
        await navigator.serviceWorker.ready;
      } catch (error) {
        console.log('Service worker registration failed:', error);
      }
    }
    
    startReminderChecker();
    return notificationPermission === 'granted';
  }
}

// Schedule all notifications in advance (works in background)
async function scheduleAllNotifications(): Promise<void> {
  if (!isCapacitor) return;
  
  try {
    // Cancel all existing scheduled notifications
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      const ids = pending.notifications.map(n => n.id);
      await LocalNotifications.cancel({ notifications: ids.map(id => ({ id })) });
    }
    
    const notifications: any[] = [];
    const now = Date.now();
    const tasks = await getTasks();
    const routines = await getRoutines();
    
    // Schedule task notifications
    for (const task of tasks) {
      if (task.completed || !task.time) continue;
      
      const taskDate = new Date(`${task.date}T${task.time}`);
      const taskTime = taskDate.getTime();
      
      // Always schedule a reminder at task time if time is set (default behavior)
      if (taskTime > now) {
        const notificationId = `task-${task.id}-atTime-${task.date}`;
        const numericId = Math.abs(hashCode(notificationId));
        
        notifications.push({
          id: numericId,
          title: `⏰ Task Reminder`,
          body: `${task.title} is due now!`,
          schedule: { at: new Date(taskTime) },
          channelId: ANDROID_REMINDER_CHANNEL_ID,
          sound: 'default',
          actionTypeId: 'TASK_ACTION',
          extra: {
            notificationId,
            type: 'task',
            title: `⏰ Task Reminder`,
            body: `${task.title} is due now!`
          },
          actions: [
            { id: 'snooze', title: '⏰ Snooze 5 min' },
            { id: 'dismiss', title: '✓ Dismiss' }
          ]
        });
      }
      
      // Schedule quick reminders (1day, 1hour) if selected
      // Filter out 'atTime' for backward compatibility (it's now automatic)
      for (const reminder of (task.reminders || []).filter(r => r !== 'atTime')) {
        const notificationId = `task-${task.id}-${reminder}-${task.date}`;
        let scheduleTime: number | null = null;
        let reminderText = '';
        
        if (reminder === '1hour') {
          scheduleTime = taskTime - (60 * 60 * 1000); // 1 hour before
          reminderText = 'in 1 hour';
        } else if (reminder === '1day') {
          scheduleTime = taskTime - (24 * 60 * 60 * 1000); // 1 day before
          reminderText = 'tomorrow';
        }
        
        if (scheduleTime && scheduleTime > now) {
          const numericId = Math.abs(hashCode(notificationId));
          
          notifications.push({
            id: numericId,
            title: `⏰ Task Reminder`,
            body: `${task.title} is due ${reminderText}!`,
            schedule: { at: new Date(scheduleTime) },
            channelId: ANDROID_REMINDER_CHANNEL_ID,
            sound: 'default',
            actionTypeId: 'TASK_ACTION',
            extra: {
              notificationId,
              type: 'task',
              title: `⏰ Task Reminder`,
              body: `${task.title} is due ${reminderText}!`
            },
            actions: [
              { id: 'snooze', title: '⏰ Snooze 5 min' },
              { id: 'dismiss', title: '✓ Dismiss' }
            ]
          });
        }
      }
      
      // Schedule custom reminder if set
      if (task.customReminder) {
        const { days, hours, minutes } = task.customReminder;
        const offsetMs = (days * 24 * 60 + hours * 60 + minutes) * 60 * 1000;
        const scheduleTime = taskTime - offsetMs;
        
        if (scheduleTime > now) {
          const notificationId = `task-${task.id}-custom-${task.date}`;
          const numericId = Math.abs(hashCode(notificationId));
          
          // Build reminder text
          const parts: string[] = [];
          if (days > 0) parts.push(`${days} day${days !== 1 ? 's' : ''}`);
          if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`);
          if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`);
          const reminderText = parts.join(', ');
          
          notifications.push({
            id: numericId,
            title: `⏰ Task Reminder`,
            body: `${task.title} is due in ${reminderText}!`,
            schedule: { at: new Date(scheduleTime) },
            channelId: ANDROID_REMINDER_CHANNEL_ID,
            sound: 'default',
            actionTypeId: 'TASK_ACTION',
            extra: {
              notificationId,
              type: 'task',
              title: `⏰ Task Reminder`,
              body: `${task.title} is due in ${reminderText}!`
            },
            actions: [
              { id: 'snooze', title: '⏰ Snooze 5 min' },
              { id: 'dismiss', title: '✓ Dismiss' }
            ]
          });
        }
      }
    }
    
    // Schedule routine notifications
    for (const routine of routines) {
      if (!routine.enabled) continue;
      
      // Get selected days (0=Sunday, 1=Monday, ..., 6=Saturday)
      // If undefined/empty, default to all days (backward compatibility)
      const routineDays = routine.selectedDays && routine.selectedDays.length > 0
        ? routine.selectedDays
        : [0, 1, 2, 3, 4, 5, 6]; // All days
      
      // Schedule for the next 30 days
      for (let day = 0; day < 30; day++) {
        const scheduleDate = new Date();
        scheduleDate.setDate(scheduleDate.getDate() + day);
        const scheduleDateString = getLocalDateString(scheduleDate);
        
        // Get day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
        const dayOfWeek = scheduleDate.getDay();
        
        // Skip if this day is not in the routine's selected days
        if (!routineDays.includes(dayOfWeek)) continue;
        
        // Skip if already completed on this date
        if (routine.lastCompleted === scheduleDateString && day === 0) continue;
        
        const [hours, minutes] = routine.time.split(':').map(Number);
        const scheduleTime = new Date(scheduleDate);
        scheduleTime.setHours(hours, minutes, 0, 0);
        const scheduleTimeMs = scheduleTime.getTime();
        
        // Schedule TWO notifications per routine per day:
        // 1. 5 minutes BEFORE the routine time
        // 2. AT the exact routine time
        
        // Notification 1: 5 minutes before
        const reminderTimeMs = scheduleTimeMs - (5 * 60 * 1000); // 5 minutes before
        if (reminderTimeMs > now) {
          const reminderNotificationId = `routine-${routine.id}-${scheduleDateString}-reminder`;
          const reminderTitle = `🔄 Routine Reminder: ${routine.icon} ${routine.name}`;
          const reminderBody = `Starting in 5 minutes!`;
          
          const reminderNumericId = Math.abs(hashCode(reminderNotificationId));
          
          notifications.push({
            id: reminderNumericId,
            title: reminderTitle,
            body: reminderBody,
            schedule: { at: new Date(reminderTimeMs) },
            channelId: ANDROID_REMINDER_CHANNEL_ID,
            sound: 'default',
            actionTypeId: 'ROUTINE_ACTION',
            extra: {
              notificationId: reminderNotificationId,
              type: 'routine',
              title: reminderTitle,
              body: reminderBody,
              routineId: routine.id,
              date: scheduleDateString,
              isReminder: true // Flag to distinguish from main notification
            },
            actions: [
              { id: 'dismiss', title: '✓ Dismiss' }
            ]
          });
        }
        
        // Notification 2: At exact routine time
        if (scheduleTimeMs > now) {
          const notificationId = `routine-${routine.id}-${scheduleDateString}`;
          const title = `🔄 Routine Time: ${routine.icon} ${routine.name}`;
          const body = routine.currentStreak > 0 
            ? `Keep your ${routine.currentStreak}-day streak going!`
            : `Time to start building this habit!`;
          
          const numericId = Math.abs(hashCode(notificationId));
          
          notifications.push({
            id: numericId,
            title,
            body,
            schedule: { at: new Date(scheduleTimeMs) },
            // Use the same high‑importance Android channel for routines.
            channelId: ANDROID_REMINDER_CHANNEL_ID,
            sound: 'default',
            actionTypeId: 'ROUTINE_ACTION',
            extra: {
              notificationId,
              type: 'routine',
              title,
              body,
              routineId: routine.id,
              date: scheduleDateString
            },
            actions: [
              { id: 'dismiss', title: '✓ Done' }
            ]
          });
        }
      }
    }
    
    // Schedule all notifications
    if (notifications.length > 0) {
      await LocalNotifications.schedule({
        notifications
      });
      console.log(`Scheduled ${notifications.length} notifications`);
    }
  } catch (error) {
    console.error('Error scheduling notifications:', error);
  }
}

// Hash function to convert string ID to numeric ID
function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash;
}

// Stop current playing audio
export function stopAlarm(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
}

// Play custom audio file
function playCustomAudio(audioData: string): Promise<void> {
  return new Promise((resolve) => {
    stopAlarm();
    currentAudio = new Audio(audioData);
    currentAudio.volume = 0.7;
    currentAudio.onended = () => resolve();
    currentAudio.onerror = () => resolve();
    currentAudio.play().catch(() => resolve());
    
    // Auto-stop after 10 seconds
    setTimeout(() => {
      stopAlarm();
      resolve();
    }, 10000);
  });
}

// Play alarm sound using custom sound, default MP3, or Web Audio API fallback
export async function playAlarmSound(type: 'task' | 'routine' = 'task'): Promise<void> {
  // Priority 1: Check for user-uploaded custom sound first
  const customSounds = getCustomSounds();
  const customSound = customSounds[type];
  
  if (customSound) {
    await playCustomAudio(customSound);
    return;
  }

  // Priority 2: Use default MP3 files from public/sounds/
  const defaultSoundPath = type === 'task' 
    ? '/sounds/task_default.mp3'
    : '/sounds/routine_default.mp3';

  try {
    // Try to load and play the default MP3 file
    stopAlarm();
    currentAudio = new Audio(defaultSoundPath);
    currentAudio.volume = 0.7;
    
    // Set up error handler before attempting to play
    currentAudio.onerror = () => {
      // If MP3 fails to load, fall back to Web Audio
      console.log(`Default ${type} sound failed to load, using Web Audio fallback`);
      currentAudio = null;
      playWebAudioFallback(type);
    };
    
    currentAudio.onended = () => {
      currentAudio = null;
    };
    
    // Attempt to play the audio
    try {
      await currentAudio.play();
      // Audio started successfully - set auto-stop timer
      setTimeout(() => {
        stopAlarm();
      }, 10000);
      return;
    } catch (playError) {
      // Play failed (e.g., user interaction required, file not found)
      console.log(`Default ${type} sound play failed, using Web Audio fallback`);
      currentAudio = null;
      playWebAudioFallback(type);
      return;
    }
  } catch (error) {
    // If Audio creation fails, fall back to Web Audio
    console.log(`Default ${type} sound creation failed, using Web Audio fallback`);
    currentAudio = null;
    playWebAudioFallback(type);
  }

  // Priority 3: Fallback to Web Audio API sounds if MP3 fails
  playWebAudioFallback(type);
}

// Web Audio API fallback (original beep sounds)
function playWebAudioFallback(type: 'task' | 'routine'): void {
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Different tones for different notification types
    if (type === 'routine') {
      // Ascending cheerful tone for routines
      oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime); // C5
      oscillator.frequency.setValueAtTime(659.25, audioContext.currentTime + 0.15); // E5
      oscillator.frequency.setValueAtTime(783.99, audioContext.currentTime + 0.3); // G5
    } else {
      // Alert tone for tasks
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
      oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.1);
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime + 0.2);
    }

    oscillator.type = 'sine';
    
    // Envelope for smoother sound
    gainNode.gain.setValueAtTime(0, audioContext.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.5, audioContext.currentTime + 0.02);
    gainNode.gain.linearRampToValueAtTime(0.3, audioContext.currentTime + 0.2);
    gainNode.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.5);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);

    // Play multiple beeps for more noticeable alarm
    setTimeout(() => playBeep(type), 600);
    setTimeout(() => playBeep(type), 1200);
  } catch (error) {
    console.error('Error playing Web Audio fallback sound:', error);
  }
}

function playBeep(type: 'task' | 'routine'): void {
  if (!audioContext) return;
  
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.frequency.setValueAtTime(type === 'routine' ? 783.99 : 800, audioContext.currentTime);
  oscillator.type = 'sine';
  
  gainNode.gain.setValueAtTime(0, audioContext.currentTime);
  gainNode.gain.linearRampToValueAtTime(0.4, audioContext.currentTime + 0.02);
  gainNode.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.3);

  oscillator.start(audioContext.currentTime);
  oscillator.stop(audioContext.currentTime + 0.3);
}

// Snooze a notification - reschedule to trigger again
export async function snoozeNotification(notificationId: string, minutes: number = 5): Promise<{ snoozed: boolean; snoozeCount: number; showToxic: boolean }> {
  const currentCount = snoozeCount.get(notificationId) || 0;
  const newCount = currentCount + 1;
  snoozeCount.set(notificationId, newCount);
  
  // Remove from triggered so it can fire again
  triggeredNotifications.delete(notificationId);
  
  // Set snooze until time - notification will re-trigger after this
  const snoozeUntil = Date.now() + (minutes * 60 * 1000);
  snoozedUntil.set(notificationId, snoozeUntil);
  
  // Schedule a snooze notification using Capacitor if available
  if (isCapacitor) {
    try {
      const snoozeTime = new Date(snoozeUntil);
      const numericId = Math.abs(hashCode(`${notificationId}-snooze-${snoozeUntil}`));
      
      await LocalNotifications.schedule({
        notifications: [{
          id: numericId,
          title: '⏰ Task Reminder',
          body: 'Snoozed reminder',
          schedule: { at: snoozeTime },
          // Snoozed reminders also use the same loud, high‑importance channel.
          channelId: ANDROID_REMINDER_CHANNEL_ID,
          sound: 'default',
          actionTypeId: 'TASK_ACTION',
          extra: {
            notificationId,
            type: 'task',
            isSnooze: true
          },
          actions: [
            { id: 'snooze', title: '⏰ Snooze 5 min' },
            { id: 'dismiss', title: '✓ Dismiss' }
          ]
        }]
      });
    } catch (error) {
      console.error('Error scheduling snooze notification:', error);
    }
  } else {
    // Web fallback - schedule a wake-up check after snooze period
    setTimeout(() => {
      snoozedUntil.delete(notificationId);
      checkTaskReminders();
      checkRoutineReminders();
    }, minutes * 60 * 1000);
  }
  
  stopAlarm();
  
  return {
    snoozed: true,
    snoozeCount: newCount,
    showToxic: newCount > 2
  };
}

// Get snooze count for a notification
export function getSnoozeCount(notificationId: string): number {
  return snoozeCount.get(notificationId) || 0;
}

// Check if notification is snoozed
function isNotificationSnoozed(notificationId: string): boolean {
  const until = snoozedUntil.get(notificationId);
  if (!until) return false;
  
  if (Date.now() >= until) {
    snoozedUntil.delete(notificationId);
    return false;
  }
  return true;
}

// Notification callback for snooze action
type NotificationCallback = (action: 'dismiss' | 'snooze', notificationId: string) => void;
let notificationCallback: NotificationCallback | null = null;

export function setNotificationCallback(callback: NotificationCallback | null): void {
  notificationCallback = callback;
}

// Show notification (for immediate display or web fallback)
export async function showNotification(
  title: string, 
  body: string, 
  type: 'task' | 'routine' = 'task',
  notificationId?: string
): Promise<void> {
  if (isCapacitor) {
    // On native, notifications are scheduled in advance, but we can also show immediate ones
    try {
      const numericId = Math.abs(hashCode(notificationId || `${type}-${Date.now()}`));
      await LocalNotifications.schedule({
        notifications: [{
          id: numericId,
          title,
          body,
          schedule: { at: new Date(Date.now() + 100) }, // Schedule 100ms from now
          // Ensure immediate notifications also go through the loud channel.
          channelId: ANDROID_REMINDER_CHANNEL_ID,
          sound: 'default',
          actionTypeId: type === 'routine' ? 'ROUTINE_ACTION' : 'TASK_ACTION',
          extra: {
            notificationId: notificationId || `${type}-${Date.now()}`,
            type,
            title,
            body
          },
          actions: type === 'routine' 
            ? [{ id: 'dismiss', title: '✓ Done' }]
            : [
                { id: 'snooze', title: '⏰ Snooze 5 min' },
                { id: 'dismiss', title: '✓ Dismiss' }
              ]
        }]
      });
      
      // Play sound
      await playAlarmSound(type);
    } catch (error) {
      console.error('Error showing Capacitor notification:', error);
    }
  } else {
    // Web fallback
    await playAlarmSound(type);
    
    if (notificationPermission === 'granted' && serviceWorkerRegistration) {
      try {
        const actions = type === 'routine' 
          ? [{ action: 'dismiss', title: '✓ Done' }]
          : [
              { action: 'snooze', title: '⏰ Snooze 5 min' },
              { action: 'dismiss', title: '✓ Dismiss' }
            ];
        
        const options: any = {
          body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          tag: notificationId || `${type}-${Date.now()}`,
          requireInteraction: true,
          vibrate: [200, 100, 200, 100, 200],
          actions,
          data: {
            notificationId: notificationId || `${type}-${Date.now()}`,
            type,
            title,
            body
          }
        };
        await serviceWorkerRegistration.showNotification(title, options);
      } catch (error) {
        console.log('Service worker notification failed, falling back:', error);
        showFallbackNotification(title, body, notificationId);
      }
    } else if (notificationPermission === 'granted' && 'Notification' in window) {
      showFallbackNotification(title, body, notificationId);
    }
  }
}

// Fallback notification when service worker is not available
function showFallbackNotification(title: string, body: string, notificationId?: string): void {
  const notification = new Notification(title, {
    body,
    icon: '/favicon.ico',
    tag: notificationId || `notification-${Date.now()}`,
    requireInteraction: true,
  });

  notification.onclick = () => {
    notification.close();
    if (notificationCallback && notificationId) {
      notificationCallback('dismiss', notificationId);
    }
  };

  setTimeout(() => notification.close(), 30000);
}

// Get local date string without timezone issues
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get local time string
export function getLocalTimeString(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// Storage for triggered notifications (to prevent duplicates)
const triggeredNotifications = new Set<string>();

// Active notification for snooze UI
export interface ActiveNotification {
  id: string;
  title: string;
  body: string;
  type: 'task' | 'routine';
  snoozeCount: number;
}

let activeNotifications: ActiveNotification[] = [];
let notificationUpdateCallback: ((notifications: ActiveNotification[]) => void) | null = null;

export function setNotificationUpdateCallback(callback: ((notifications: ActiveNotification[]) => void) | null): void {
  notificationUpdateCallback = callback;
}

export function getActiveNotifications(): ActiveNotification[] {
  return activeNotifications;
}

function addActiveNotification(notification: ActiveNotification): void {
  // Remove existing notification with same ID
  activeNotifications = activeNotifications.filter(n => n.id !== notification.id);
  activeNotifications.push(notification);
  notificationUpdateCallback?.(activeNotifications);
}

export async function dismissNotification(notificationId: string): Promise<void> {
  activeNotifications = activeNotifications.filter(n => n.id !== notificationId);
  notificationUpdateCallback?.(activeNotifications);
  stopAlarm();
  
  // Cancel scheduled notification if using Capacitor
  if (isCapacitor) {
    try {
      const pending = await LocalNotifications.getPending();
      const notification = pending.notifications.find(n => {
        const extra = n.extra || {};
        return extra.notificationId === notificationId;
      });
      if (notification) {
        await LocalNotifications.cancel({ notifications: [{ id: notification.id }] });
      }
    } catch (error) {
      console.error('Error canceling notification:', error);
    }
  }
}

export async function handleSnooze(notificationId: string, minutes: number = 5): Promise<{ showToxic: boolean; toxicMessage: string | null }> {
  const result = await snoozeNotification(notificationId, minutes);
  await dismissNotification(notificationId);
  
  let toxicMessage: string | null = null;
  if (result.showToxic) {
    const profile = await getProfile();
    if (profile?.toxicModeEnabled) {
      toxicMessage = getRandomToxicMessage('ignoredReminder');
    }
  }
  
  return { showToxic: result.showToxic && !!toxicMessage, toxicMessage };
}

// Check and trigger task reminders (for web fallback and rescheduling)
async function checkTaskReminders(): Promise<void> {
  // On native platforms, notifications are scheduled in advance
  // This function is mainly for web fallback and rescheduling when tasks change
  if (isCapacitor) {
    // Reschedule all notifications when tasks might have changed
    await scheduleAllNotifications();
    return;
  }
  
  const now = new Date();
  const currentDate = getLocalDateString(now);
  const currentTime = getLocalTimeString(now);
  
  try {
    const tasks = await getTasks();
    
    for (const task of tasks) {
      if (task.completed || !task.time) continue;
      
      const taskDateTime = new Date(`${task.date}T${task.time}`);
      const diffMs = taskDateTime.getTime() - now.getTime();
      const diffMinutes = diffMs / (1000 * 60);
      const diffHours = diffMinutes / 60;
      
      // Always check for task-time reminder (default behavior)
      const atTimeNotificationId = `task-${task.id}-atTime-${task.date}`;
      if (!triggeredNotifications.has(atTimeNotificationId) && 
          !isNotificationSnoozed(atTimeNotificationId) &&
          task.date === currentDate && 
          task.time === currentTime) {
        triggeredNotifications.add(atTimeNotificationId);
        const title = `⏰ Task Reminder`;
        const body = `${task.title} is due now!`;
        
        addActiveNotification({
          id: atTimeNotificationId,
          title,
          body,
          type: 'task',
          snoozeCount: getSnoozeCount(atTimeNotificationId)
        });
        
        showNotification(title, body, 'task', atTimeNotificationId);
      }
      
      // Check quick reminders (1day, 1hour) if selected
      for (const reminder of task.reminders || []) {
        const notificationId = `task-${task.id}-${reminder}-${task.date}`;
        
        if (triggeredNotifications.has(notificationId)) continue;
        if (isNotificationSnoozed(notificationId)) continue;
        
        let shouldTrigger = false;
        let reminderText = '';
        
        if (reminder === '1hour' && diffMinutes > 55 && diffMinutes <= 60) {
          shouldTrigger = true;
          reminderText = 'in 1 hour';
        } else if (reminder === '1day' && diffHours > 23.5 && diffHours <= 24) {
          shouldTrigger = true;
          reminderText = 'tomorrow';
        }
        
        if (shouldTrigger) {
          triggeredNotifications.add(notificationId);
          const title = `⏰ Task Reminder`;
          const body = `${task.title} is due ${reminderText}!`;
          
          addActiveNotification({
            id: notificationId,
            title,
            body,
            type: 'task',
            snoozeCount: getSnoozeCount(notificationId)
          });
          
          showNotification(title, body, 'task', notificationId);
        }
      }
      
      // Check custom reminder if set
      if (task.customReminder) {
        const { days, hours, minutes } = task.customReminder;
        const offsetMs = (days * 24 * 60 + hours * 60 + minutes) * 60 * 1000;
        const customReminderTime = taskDateTime.getTime() - offsetMs;
        const customDiffMs = customReminderTime - now.getTime();
        const customDiffMinutes = customDiffMs / (1000 * 60);
        
        const customNotificationId = `task-${task.id}-custom-${task.date}`;
        
        if (!triggeredNotifications.has(customNotificationId) &&
            !isNotificationSnoozed(customNotificationId) &&
            customDiffMinutes > -5 && customDiffMinutes <= 0) {
          triggeredNotifications.add(customNotificationId);
          
          const parts: string[] = [];
          if (days > 0) parts.push(`${days} day${days !== 1 ? 's' : ''}`);
          if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`);
          if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`);
          const reminderText = parts.join(', ');
          
          const title = `⏰ Task Reminder`;
          const body = `${task.title} is due in ${reminderText}!`;
          
          addActiveNotification({
            id: customNotificationId,
            title,
            body,
            type: 'task',
            snoozeCount: getSnoozeCount(customNotificationId)
          });
          
          showNotification(title, body, 'task', customNotificationId);
        }
      }
    }
  } catch (error) {
    console.error('Error checking task reminders:', error);
  }
}

// Check and trigger routine reminders (for web fallback and rescheduling)
async function checkRoutineReminders(): Promise<void> {
  // On native platforms, notifications are scheduled in advance
  // This function is mainly for web fallback and rescheduling when routines change
  if (isCapacitor) {
    // Reschedule all notifications when routines might have changed
    await scheduleAllNotifications();
    return;
  }
  
  const now = new Date();
  const currentDate = getLocalDateString(now);
  const currentTime = getLocalTimeString(now);
  const currentDayOfWeek = now.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
  
  try {
    const routines = await getRoutines();
    
    for (const routine of routines) {
      if (!routine.enabled) continue;
      
      // Check if routine is active on current day of week
      const routineDays = routine.selectedDays && routine.selectedDays.length > 0
        ? routine.selectedDays
        : [0, 1, 2, 3, 4, 5, 6]; // All days if undefined/empty
      
      if (!routineDays.includes(currentDayOfWeek)) continue;
      
      const notificationId = `routine-${routine.id}-${currentDate}`;
      
      if (isNotificationSnoozed(notificationId)) continue;
      
      // Check if it's time for this routine (at exact time or 5 min before)
      const [hours, minutes] = routine.time.split(':').map(Number);
      const routineTime = new Date(now);
      routineTime.setHours(hours, minutes, 0, 0);
      const routineTimeMs = routineTime.getTime();
      const reminderTimeMs = routineTimeMs - (5 * 60 * 1000); // 5 minutes before
      
      const nowMs = now.getTime();
      const isReminderTime = nowMs >= reminderTimeMs && nowMs < routineTimeMs;
      const isRoutineTime = Math.abs(nowMs - routineTimeMs) < 60000; // Within 1 minute of routine time
      
      if ((isReminderTime || isRoutineTime) && !triggeredNotifications.has(notificationId)) {
        // Only notify if not already completed today
        if (routine.lastCompleted !== currentDate) {
          triggeredNotifications.add(notificationId);
          const title = isReminderTime 
            ? `🔄 Routine Reminder: ${routine.icon} ${routine.name}`
            : `🔄 Routine Time: ${routine.icon} ${routine.name}`;
          const body = isReminderTime
            ? `Starting in 5 minutes!`
            : routine.currentStreak > 0 
              ? `Keep your ${routine.currentStreak}-day streak going!`
              : `Time to start building this habit!`;
          
          addActiveNotification({
            id: notificationId,
            title,
            body,
            type: 'routine',
            snoozeCount: getSnoozeCount(notificationId)
          });
          
          showNotification(title, body, 'routine', notificationId);
        }
      }
    }
  } catch (error) {
    console.error('Error checking routine reminders:', error);
  }
}

// Start the reminder checker
function startReminderChecker(): void {
  // On native platforms, we reschedule periodically to catch new tasks/routines
  // On web, we check every minute
  if (checkInterval) {
    clearInterval(checkInterval);
  }
  
  if (isCapacitor) {
    // Reschedule every 5 minutes to catch new tasks/routines
    checkInterval = setInterval(() => {
      scheduleAllNotifications();
    }, 5 * 60 * 1000); // Every 5 minutes
  } else {
    // Check every minute on web
    checkInterval = setInterval(() => {
      checkTaskReminders();
      checkRoutineReminders();
    }, 60000); // Check every minute
  }
  
  // Also check immediately
  if (isCapacitor) {
    scheduleAllNotifications();
  } else {
    checkTaskReminders();
    checkRoutineReminders();
  }
}

// Stop the reminder checker
export function stopReminderChecker(): void {
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }
}

// Reschedule all notifications (useful when tasks/routines are added/updated)
export async function rescheduleNotifications(): Promise<void> {
  if (isCapacitor) {
    await scheduleAllNotifications();
  }
}

// Manual trigger for testing
export function testAlarm(type: 'task' | 'routine' = 'task'): void {
  const notificationId = `test-${type}-${Date.now()}`;
  const title = type === 'routine' ? '🔄 Test Routine Reminder' : '⏰ Test Task Reminder';
  const body = 'This is a test notification. Your reminders are working!';
  
  addActiveNotification({
    id: notificationId,
    title,
    body,
    type,
    snoozeCount: 0
  });
  
  showNotification(title, body, type, notificationId);
}
