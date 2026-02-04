// Local storage utilities for offline-first app
// All data persists in IndexedDB for full offline support

import { openDB, DBSchema, IDBPDatabase } from 'idb';

export interface Task {
  id: string;
  title: string;
  description?: string;
  date: string; // ISO date string YYYY-MM-DD
  time?: string; // HH:MM format
  completed: boolean;
  completedAt?: string;
  reminders: ReminderType[]; // Quick reminders: '1day' | '1hour'
  customReminder?: CustomReminder; // Optional custom reminder offset
  createdAt: string;
}

export type ReminderType = '1day' | '1hour'; // 'atTime' removed - always scheduled automatically if time is set

export interface CustomReminder {
  days: number;
  hours: number;
  minutes: number;
}

export interface Routine {
  id: string;
  name: string;
  icon: string;
  time: string; // HH:MM format
  enabled: boolean;
  currentStreak: number;
  bestStreak: number;
  lastCompleted?: string; // ISO date
  createdAt: string;
  // Days of week when routine is active (0=Sunday, 1=Monday, ..., 6=Saturday)
  // If undefined or empty, defaults to all days (backward compatibility)
  selectedDays?: number[];
}

export interface UserProfile {
  id: string;
  name?: string;
  age?: number;
  gender?: string;
  habits?: string[];
  interests?: string[];
  hobbies?: string[];
  passion?: string;
  energyPreference?: 'morning' | 'night' | 'flexible';
  setupComplete: boolean;
  toxicModeEnabled: boolean;
  createdAt: string;
}

export interface StreakHistory {
  id: string;
  date: string;
  routineId: string;
  completed: boolean;
}

interface ProductivityDB extends DBSchema {
  tasks: {
    key: string;
    value: Task;
    indexes: { 'by-date': string };
  };
  routines: {
    key: string;
    value: Routine;
  };
  profile: {
    key: string;
    value: UserProfile;
  };
  streakHistory: {
    key: string;
    value: StreakHistory;
    indexes: { 'by-date': string; 'by-routine': string };
  };
}

let db: IDBPDatabase<ProductivityDB> | null = null;

export async function initDB(): Promise<IDBPDatabase<ProductivityDB>> {
  if (db) return db;
  
  db = await openDB<ProductivityDB>('productivity-db', 1, {
    upgrade(db) {
      // Tasks store
      const taskStore = db.createObjectStore('tasks', { keyPath: 'id' });
      taskStore.createIndex('by-date', 'date');
      
      // Routines store
      db.createObjectStore('routines', { keyPath: 'id' });
      
      // Profile store
      db.createObjectStore('profile', { keyPath: 'id' });
      
      // Streak history store
      const streakStore = db.createObjectStore('streakHistory', { keyPath: 'id' });
      streakStore.createIndex('by-date', 'date');
      streakStore.createIndex('by-routine', 'routineId');
    },
  });
  
  return db;
}

// Generate unique IDs
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Task operations
export async function getTasks(): Promise<Task[]> {
  const database = await initDB();
  return database.getAll('tasks');
}

export async function getTasksByDate(date: string): Promise<Task[]> {
  const database = await initDB();
  return database.getAllFromIndex('tasks', 'by-date', date);
}

export async function addTask(task: Omit<Task, 'id' | 'createdAt'>): Promise<Task> {
  const database = await initDB();
  const newTask: Task = {
    ...task,
    id: generateId(),
    createdAt: new Date().toISOString(),
  };
  await database.put('tasks', newTask);
  return newTask;
}

export async function updateTask(task: Task): Promise<Task> {
  const database = await initDB();
  await database.put('tasks', task);
  return task;
}

export async function deleteTask(id: string): Promise<void> {
  const database = await initDB();
  await database.delete('tasks', id);
}

// Routine operations
export async function getRoutines(): Promise<Routine[]> {
  const database = await initDB();
  return database.getAll('routines');
}

export async function addRoutine(routine: Omit<Routine, 'id' | 'createdAt' | 'currentStreak' | 'bestStreak'>): Promise<Routine> {
  const database = await initDB();
  const newRoutine: Routine = {
    ...routine,
    id: generateId(),
    currentStreak: 0,
    bestStreak: 0,
    createdAt: new Date().toISOString(),
  };
  await database.put('routines', newRoutine);
  return newRoutine;
}

export async function updateRoutine(routine: Routine): Promise<Routine> {
  const database = await initDB();
  await database.put('routines', routine);
  return routine;
}

export async function deleteRoutine(id: string): Promise<void> {
  const database = await initDB();
  
  // Delete all streak history entries for this routine
  const allHistory = await database.getAllFromIndex('streakHistory', 'by-routine', id);
  for (const history of allHistory) {
    await database.delete('streakHistory', history.id);
  }
  
  // Delete the routine itself
  await database.delete('routines', id);
}

// Check if a routine is completed on a specific date
export async function isRoutineCompletedOnDate(routineId: string, date: string): Promise<boolean> {
  const database = await initDB();
  const historyId = `${routineId}-${date}`;
  const history = await database.get('streakHistory', historyId);
  return history?.completed === true;
}

// Get completion date for a routine (most recent)
export async function getRoutineLastCompleted(routineId: string): Promise<string | undefined> {
  const database = await initDB();
  const routine = await database.get('routines', routineId);
  return routine?.lastCompleted;
}

// Complete a routine for a specific date (manual completion only)
export async function completeRoutine(id: string, date?: string): Promise<Routine | null> {
  const database = await initDB();
  const routine = await database.get('routines', id);
  if (!routine) return null;
  
  const targetDate = date || new Date().toISOString().split('T')[0];
  
  // Check if already completed on this date
  const historyId = `${id}-${targetDate}`;
  const existingHistory = await database.get('streakHistory', historyId);
  if (existingHistory?.completed === true) {
    return routine; // Already completed
  }
  
  // Record completion in streak history
  await database.put('streakHistory', {
    id: historyId,
    date: targetDate,
    routineId: id,
    completed: true,
  });
  
  // Update routine's lastCompleted to the most recent completion
  // Calculate streak based on consecutive days of completion
  const allHistory = await database.getAllFromIndex('streakHistory', 'by-routine', id);
  const completedDates = allHistory
    .filter(h => h.completed)
    .map(h => h.date)
    .sort()
    .reverse(); // Most recent first
  
  // Calculate current streak (consecutive days from most recent completion)
  let currentStreak = 0;
  if (completedDates.length > 0) {
    const mostRecent = completedDates[0];
    const checkDate = new Date(mostRecent);
    let consecutive = true;
    let streakDays = 0;
    
    while (consecutive && streakDays < 365) { // Cap at 1 year
      const checkDateStr = checkDate.toISOString().split('T')[0];
      if (completedDates.includes(checkDateStr)) {
        streakDays++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        consecutive = false;
      }
    }
    currentStreak = streakDays;
  }
  
  const updatedRoutine: Routine = {
    ...routine,
    currentStreak,
    bestStreak: Math.max(routine.bestStreak, currentStreak),
    lastCompleted: completedDates[0] || targetDate,
  };
  
  await database.put('routines', updatedRoutine);
  return updatedRoutine;
}

// Uncomplete a routine for a specific date (undo completion)
export async function uncompleteRoutine(id: string, date: string): Promise<Routine | null> {
  const database = await initDB();
  const routine = await database.get('routines', id);
  if (!routine) return null;
  
  const historyId = `${id}-${date}`;
  await database.delete('streakHistory', historyId);
  
  // Recalculate streak
  const allHistory = await database.getAllFromIndex('streakHistory', 'by-routine', id);
  const completedDates = allHistory
    .filter(h => h.completed)
    .map(h => h.date)
    .sort()
    .reverse();
  
  let currentStreak = 0;
  if (completedDates.length > 0) {
    const mostRecent = completedDates[0];
    const checkDate = new Date(mostRecent);
    let consecutive = true;
    let streakDays = 0;
    
    while (consecutive && streakDays < 365) {
      const checkDateStr = checkDate.toISOString().split('T')[0];
      if (completedDates.includes(checkDateStr)) {
        streakDays++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        consecutive = false;
      }
    }
    currentStreak = streakDays;
  }
  
  const updatedRoutine: Routine = {
    ...routine,
    currentStreak,
    lastCompleted: completedDates[0],
  };
  
  await database.put('routines', updatedRoutine);
  return updatedRoutine;
}

// Profile operations
export async function getProfile(): Promise<UserProfile | null> {
  const database = await initDB();
  const profiles = await database.getAll('profile');
  return profiles[0] || null;
}

export async function saveProfile(profile: Partial<UserProfile>): Promise<UserProfile> {
  const database = await initDB();
  const existing = await getProfile();
  
  const updatedProfile: UserProfile = {
    id: existing?.id || 'user-profile',
    name: profile.name ?? existing?.name,
    age: profile.age ?? existing?.age,
    gender: profile.gender ?? existing?.gender,
    habits: profile.habits ?? existing?.habits ?? [],
    interests: profile.interests ?? existing?.interests ?? [],
    hobbies: profile.hobbies ?? existing?.hobbies ?? [],
    passion: profile.passion ?? existing?.passion,
    energyPreference: profile.energyPreference ?? existing?.energyPreference ?? 'flexible',
    setupComplete: profile.setupComplete ?? existing?.setupComplete ?? false,
    toxicModeEnabled: profile.toxicModeEnabled ?? existing?.toxicModeEnabled ?? false,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
  
  await database.put('profile', updatedProfile);
  return updatedProfile;
}

// Check for broken streaks (call this daily)
export async function checkBrokenStreaks(): Promise<string[]> {
  const database = await initDB();
  const routines = await database.getAll('routines');
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];
  
  const brokenStreaks: string[] = [];
  
  for (const routine of routines) {
    if (!routine.enabled) continue;
    if (routine.currentStreak === 0) continue;
    
    // If last completed is before yesterday, streak is broken
    if (routine.lastCompleted && routine.lastCompleted < yesterdayStr) {
      const updatedRoutine: Routine = {
        ...routine,
        currentStreak: 0,
      };
      await database.put('routines', updatedRoutine);
      brokenStreaks.push(routine.name);
    }
  }
  
  return brokenStreaks;
}

// Get suggestions based on profile, time, and incomplete tasks
export async function getSuggestions(): Promise<string[]> {
  const profile = await getProfile();
  const tasks = await getTasks();
  const routines = await getRoutines();
  
  const now = new Date();
  const hour = now.getHours();
  const today = now.toISOString().split('T')[0];
  
  const suggestions: string[] = [];
  
  // Check incomplete tasks for today
  const incompleteTodayTasks = tasks.filter(t => t.date === today && !t.completed);
  if (incompleteTodayTasks.length > 0) {
    suggestions.push(`Complete "${incompleteTodayTasks[0].title}" - it's due today!`);
  }
  
  // Check uncompleted routines
  const uncompletedRoutines = routines.filter(r => r.enabled && r.lastCompleted !== today);
  if (uncompletedRoutines.length > 0) {
    suggestions.push(`Time for your "${uncompletedRoutines[0].name}" routine - don't break your streak!`);
  }
  
  // Time-based suggestions
  if (hour >= 6 && hour < 12) {
    if (profile?.energyPreference === 'morning') {
      suggestions.push("Your peak energy time! Tackle your hardest task now.");
    }
    suggestions.push("Morning focus session - minimize distractions for 25 minutes.");
  } else if (hour >= 12 && hour < 14) {
    suggestions.push("Post-lunch slump incoming - take a 10-minute walk.");
  } else if (hour >= 14 && hour < 18) {
    suggestions.push("Afternoon productivity block - review and organize tasks.");
  } else if (hour >= 18 && hour < 21) {
    if (profile?.energyPreference === 'night') {
      suggestions.push("Your peak energy time! Tackle creative work now.");
    }
    suggestions.push("Wind down tasks - prep for tomorrow.");
  } else {
    suggestions.push("Rest is productive too. Plan tomorrow's priorities.");
  }
  
  // Interest-based suggestions
  if (profile?.hobbies && profile.hobbies.length > 0) {
    const randomHobby = profile.hobbies[Math.floor(Math.random() * profile.hobbies.length)];
    suggestions.push(`Practice your ${randomHobby} for 20 minutes.`);
  }
  
  if (profile?.passion) {
    suggestions.push(`Work on your passion: ${profile.passion}`);
  }
  
  return suggestions.slice(0, 5);
}

// Toxic motivation messages - Harsh, direct, accountability-focused
export const TOXIC_MESSAGES = {
  skippedTask: [
    "I've seen glaciers move faster than your career. Are you waiting for a personal invitation from the universe to finally do your job?",
    "If laziness was an Olympic sport, you'd still come in fourth because you wouldn't even bother to show up for the podium.",
    "Your potential is like a 404 error: I know it's supposed to be there, but I'm tired of looking for it. Get it together.",
    "Are you naturally this unproductive, or did you have to take a masterclass in being a disappointment?",
    "I'd call you a 'self-starter,' but that would imply you've actually started something this week.",
    "You have the same 24 hours as everyone else, but somehow you're spending 23 of them acting like a background extra in your own life. Focus up.",
    "I was going to roast you properly, but I'm afraid you'd just use the heat as an excuse to sit down and take another nap.",
    "Is your goal to be the most successful person in the room, or are you just here to make sure the office chair doesn't float away?",
    "Your work ethic is like a ghost: people claim it exists, but I've yet to see any physical evidence of it. Prove me wrong.",
    "If you put half as much effort into your tasks as you do into finding excuses to avoid them, you'd be running the place by now. Pick up the pace.",
  ],
  brokenStreak: [
    "Streak broken. All that progress? Gone.",
    "You couldn't even maintain a simple routine.",
    "Winners don't skip days. Just saying.",
    "Your streak died. Will your motivation be next?",
    "Back to zero. How does that feel?",
  ],
  ignoredReminder: [
    "Reminder ignored. Self-sabotage in action.",
    "That notification existed for a reason.",
    "Ignoring problems doesn't make them disappear.",
    "You set this reminder. Past you was smarter.",
    "Every ignored reminder is a small betrayal of your goals.",
  ],
  motivational: [
    "Discipline is choosing between what you want now and what you want most.",
    "The pain of discipline is nothing compared to the pain of regret.",
    "You're not tired. You're uninspired. Fix that.",
    "Nobody cares. Work harder.",
    "Results require relentless consistency.",
  ],
  skippedRoutine: [
    "I've seen glaciers move faster than your career. Are you waiting for a personal invitation from the universe to finally do your job?",
    "If laziness was an Olympic sport, you'd still come in fourth because you wouldn't even bother to show up for the podium.",
    "Your potential is like a 404 error: I know it's supposed to be there, but I'm tired of looking for it. Get it together.",
    "Are you naturally this unproductive, or did you have to take a masterclass in being a disappointment?",
    "I'd call you a 'self-starter,' but that would imply you've actually started something this week.",
    "You have the same 24 hours as everyone else, but somehow you're spending 23 of them acting like a background extra in your own life. Focus up.",
    "I was going to roast you properly, but I'm afraid you'd just use the heat as an excuse to sit down and take another nap.",
    "Is your goal to be the most successful person in the room, or are you just here to make sure the office chair doesn't float away?",
    "Your work ethic is like a ghost: people claim it exists, but I've yet to see any physical evidence of it. Prove me wrong.",
    "If you put half as much effort into your tasks as you do into finding excuses to avoid them, you'd be running the place by now. Pick up the pace.",
  ],
};

export function getRandomToxicMessage(type: keyof typeof TOXIC_MESSAGES): string {
  const messages = TOXIC_MESSAGES[type];
  return messages[Math.floor(Math.random() * messages.length)];
}

// Get routines active on a specific day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
export async function getRoutinesForDay(dayOfWeek: number): Promise<Routine[]> {
  const database = await initDB();
  const allRoutines = await database.getAll('routines');
  return allRoutines.filter(routine => {
    if (!routine.enabled) return false;
    const routineDays = routine.selectedDays && routine.selectedDays.length > 0
      ? routine.selectedDays
      : [0, 1, 2, 3, 4, 5, 6]; // All days if undefined/empty
    return routineDays.includes(dayOfWeek);
  });
}

// Calculate combined streak: consecutive days where ALL planned routines were completed
// This is a DAY-LEVEL derived value that counts backwards from the most recent fully completed day
// A day counts toward the streak ONLY IF:
//   1. The day has at least one routine
//   2. ALL routines scheduled for that day are manually completed
export async function getCombinedStreak(): Promise<number> {
  const database = await initDB();
  const routines = await database.getAll('routines');
  const enabledRoutines = routines.filter(r => r.enabled);
  
  if (enabledRoutines.length === 0) return 0;
  
  // Helper function to check if a day is fully completed
  const isDayFullyCompleted = async (date: Date): Promise<boolean> => {
    const dateStr = date.toISOString().split('T')[0];
    const dayOfWeek = date.getDay();
    
    // Get routines that should be active on this day
    const activeRoutines = enabledRoutines.filter(routine => {
      const routineDays = routine.selectedDays && routine.selectedDays.length > 0
        ? routine.selectedDays
        : [0, 1, 2, 3, 4, 5, 6];
      return routineDays.includes(dayOfWeek);
    });
    
    // If no routines are active on this day, it doesn't count (skip it)
    if (activeRoutines.length === 0) {
      return false; // Not a valid day for streak (no routines)
    }
    
    // Check if all active routines were completed on this date
    for (const routine of activeRoutines) {
      const historyId = `${routine.id}-${dateStr}`;
      const history = await database.get('streakHistory', historyId);
      if (!history || !history.completed) {
        return false; // Not all routines completed
      }
    }
    
    return true; // All routines completed
  };
  
  // Start from today and count backwards
  // If today is incomplete, we still count backwards from yesterday
  let streak = 0;
  const checkDate = new Date();
  checkDate.setHours(0, 0, 0, 0);
  
  // First, check if today is fully completed
  const todayCompleted = await isDayFullyCompleted(checkDate);
  
  // If today is incomplete, start counting from yesterday
  if (!todayCompleted) {
    checkDate.setDate(checkDate.getDate() - 1);
  }
  
  // Count consecutive fully-completed days going backwards
  // Check up to 365 days back
  for (let i = 0; i < 365; i++) {
    const completed = await isDayFullyCompleted(checkDate);
    
    if (completed) {
      streak++;
      // Move to previous day
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      // Streak broken - stop counting
      break;
    }
  }
  
  return streak;
}

// Get date string for a specific day of week relative to today
export function getDateForDayOfWeek(dayOfWeek: number, referenceDate?: Date): string {
  const ref = referenceDate || new Date();
  const currentDay = ref.getDay();
  const diff = dayOfWeek - currentDay;
  const targetDate = new Date(ref);
  targetDate.setDate(ref.getDate() + diff);
  return targetDate.toISOString().split('T')[0];
}
