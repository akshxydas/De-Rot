// Toxic Mode Detection System
// Detects skipped tasks/routines and triggers toxic events when Toxic Mode is enabled

import { Task, Routine, getTasks, getRoutines, getProfile, getRandomToxicMessage, isRoutineCompletedOnDate } from './storage';
import { showNotification } from './notifications';
import { getLocalDateString } from './notifications';

export interface ToxicEvent {
  id: string;
  type: 'skippedTask' | 'skippedRoutine';
  entityId: string; // task.id or routine.id
  entityName: string; // task.title or routine.name
  scheduledTime: number; // timestamp when it was scheduled
  scheduledDate: string; // YYYY-MM-DD format for uniqueness
  detectedAt: number; // timestamp when skip was detected
  acknowledged: boolean; // whether the toxic screen has been shown/dismissed
  notificationSent: boolean; // whether notification has been sent (prevent re-triggering)
  message: string; // the toxic message chosen for this event (fixed, not re-randomized)
}

const TOXIC_EVENTS_KEY = 'toxic-events';
const SKIP_CHECK_INTERVAL = 60000; // Check every minute

let checkInterval: ReturnType<typeof setInterval> | null = null;

// Get all toxic events from localStorage
function getToxicEvents(): ToxicEvent[] {
  try {
    const stored = localStorage.getItem(TOXIC_EVENTS_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

// Save toxic events to localStorage
function saveToxicEvents(events: ToxicEvent[]): void {
  localStorage.setItem(TOXIC_EVENTS_KEY, JSON.stringify(events));
}

// Add a toxic event
function addToxicEvent(event: Omit<ToxicEvent, 'id' | 'detectedAt' | 'acknowledged' | 'notificationSent' | 'message'>): ToxicEvent {
  const events = getToxicEvents();
  
  // Choose message once and store it
  const messageType = event.type === 'skippedTask' ? 'skippedTask' : 'skippedRoutine';
  const message = getRandomToxicMessage(messageType);
  
  const newEvent: ToxicEvent = {
    ...event,
    id: `toxic-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    detectedAt: Date.now(),
    acknowledged: false,
    notificationSent: false,
    message,
  };
  events.push(newEvent);
  saveToxicEvents(events);
  return newEvent;
}

// Get pending toxic events (not acknowledged)
export function getPendingToxicEvents(): ToxicEvent[] {
  return getToxicEvents().filter(e => !e.acknowledged);
}

// Mark toxic event as acknowledged
export function acknowledgeToxicEvent(eventId: string): void {
  const events = getToxicEvents();
  const event = events.find(e => e.id === eventId);
  if (event) {
    event.acknowledged = true;
    saveToxicEvents(events);
  }
}

// Get a specific toxic event by ID
export function getToxicEvent(eventId: string): ToxicEvent | undefined {
  return getToxicEvents().find(e => e.id === eventId);
}

// Clear all toxic events (for testing or reset)
export function clearAllToxicEvents(): void {
  saveToxicEvents([]);
}

// Check for skipped tasks
async function checkSkippedTasks(): Promise<void> {
  const profile = await getProfile();
  if (!profile?.toxicModeEnabled) return; // Only check if Toxic Mode is ON

  const now = Date.now();
  const tasks = await getTasks();

  for (const task of tasks) {
    // Skip if task is completed
    if (task.completed) continue;

    // Skip if task doesn't have a time
    if (!task.time) continue;

    // Calculate scheduled time
    const scheduledDateTime = new Date(`${task.date}T${task.time}`);
    const scheduledTime = scheduledDateTime.getTime();

    // Skip if scheduled time is in the future
    if (scheduledTime > now) continue;

    // Check if 1 minute has passed after scheduled time
    const oneMinuteAfter = scheduledTime + (60 * 1000);
    if (now < oneMinuteAfter) continue; // Not yet 1 minute past

    // Create unique key for this skip (task + date + time)
    const scheduledDate = task.date;
    const uniqueKey = `${task.id}-${scheduledDate}-${scheduledTime}`;

    // Check if we already recorded this skip (by unique key)
    // IMPORTANT: Check if event exists regardless of acknowledged status
    // We don't want to create duplicate events for the same skip
    const events = getToxicEvents();
    const existingEvent = events.find(
      e => e.type === 'skippedTask' && 
           e.entityId === task.id &&
           e.scheduledDate === scheduledDate &&
           e.scheduledTime === scheduledTime
    );

    // If not already recorded, create toxic event and send notification ONCE
    if (!existingEvent) {
      // Create event with notificationSent = false initially
      const event = addToxicEvent({
        type: 'skippedTask',
        entityId: task.id,
        entityName: task.title,
        scheduledTime,
        scheduledDate,
      });

      // Immediately mark notification as sent BEFORE sending (prevent race condition)
      const allEvents = getToxicEvents();
      const eventIndex = allEvents.findIndex(e => e.id === event.id);
      if (eventIndex >= 0) {
        allEvents[eventIndex].notificationSent = true;
        saveToxicEvents(allEvents);
        
        // Now send notification (only once, flag already set)
        await showNotification(
          '⚠️ Task Skipped',
          event.message,
          'task',
          `toxic-${event.id}`
        );
      }
    }
  }
}

// Check for skipped routines
async function checkSkippedRoutines(): Promise<void> {
  const profile = await getProfile();
  if (!profile?.toxicModeEnabled) return; // Only check if Toxic Mode is ON

  const now = new Date();
  const today = getLocalDateString(now);
  const dayOfWeek = now.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
  const routines = await getRoutines();

  for (const routine of routines) {
    // Skip if routine is not enabled
    if (!routine.enabled) continue;

    // Check if routine is active on current day of week
    const routineDays = routine.selectedDays && routine.selectedDays.length > 0
      ? routine.selectedDays
      : [0, 1, 2, 3, 4, 5, 6]; // All days if undefined/empty

    if (!routineDays.includes(dayOfWeek)) continue;

    // Check if routine is already completed today
    const isCompleted = await isRoutineCompletedOnDate(routine.id, today);
    if (isCompleted) continue;

    // Calculate scheduled time for today
    const [hours, minutes] = routine.time.split(':').map(Number);
    const scheduledDateTime = new Date(now);
    scheduledDateTime.setHours(hours, minutes, 0, 0);
    const scheduledTime = scheduledDateTime.getTime();
    const nowTime = now.getTime();

    // Skip if scheduled time is in the future (hasn't happened yet today)
    if (scheduledTime > nowTime) continue;

    // Check if 1 minute has passed after scheduled time
    const oneMinuteAfter = scheduledTime + (60 * 1000);
    if (nowTime < oneMinuteAfter) continue; // Not yet 1 minute past

    // Check if we already recorded this skip for today (by routine + date)
    // IMPORTANT: Check if event exists regardless of acknowledged status
    // We don't want to create duplicate events for the same skip
    const events = getToxicEvents();
    const existingEvent = events.find(
      e => e.type === 'skippedRoutine' && 
           e.entityId === routine.id &&
           e.scheduledDate === today
    );

    // If not already recorded, create toxic event and send notification ONCE
    if (!existingEvent) {
      // Create event with notificationSent = false initially
      const event = addToxicEvent({
        type: 'skippedRoutine',
        entityId: routine.id,
        entityName: routine.name,
        scheduledTime,
        scheduledDate: today,
      });

      // Immediately mark notification as sent BEFORE sending (prevent race condition)
      const allEvents = getToxicEvents();
      const eventIndex = allEvents.findIndex(e => e.id === event.id);
      if (eventIndex >= 0) {
        allEvents[eventIndex].notificationSent = true;
        saveToxicEvents(allEvents);
        
        // Now send notification (only once, flag already set)
        await showNotification(
          '⚠️ Routine Skipped',
          event.message,
          'routine',
          `toxic-${event.id}`
        );
      }
    }
  }
}

// Main check function - runs periodically
async function performToxicCheck(): Promise<void> {
  try {
    await checkSkippedTasks();
    await checkSkippedRoutines();
  } catch (error) {
    console.error('Error in toxic mode check:', error);
  }
}

// Start toxic mode checking
export function startToxicModeChecker(): void {
  // Clear existing interval if any
  if (checkInterval) {
    clearInterval(checkInterval);
  }

  // Check immediately
  performToxicCheck();

  // Then check every minute
  checkInterval = setInterval(() => {
    performToxicCheck();
  }, SKIP_CHECK_INTERVAL);
}

// Stop toxic mode checking
export function stopToxicModeChecker(): void {
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }
}
