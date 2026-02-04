import { useState, useEffect } from 'react';
import { Flame, Plus, Check, MoreVertical, Trash2, Copy, Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';
import { 
  Routine, 
  getRoutinesForDay, 
  completeRoutine, 
  updateRoutine, 
  deleteRoutine,
  getCombinedStreak,
  isRoutineCompletedOnDate,
  addRoutine
} from '@/lib/storage';
import { rescheduleNotifications } from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';

interface RoutinesListProps {
  onAddRoutine: (selectedDay?: number) => void;
  refreshTrigger: number;
}

// Day labels (0=Sunday, 1=Monday, ..., 6=Saturday)
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_FULL_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function RoutinesList({ onAddRoutine, refreshTrigger }: RoutinesListProps) {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDay()); // Default to today
  const [combinedStreak, setCombinedStreak] = useState(0);
  const [showCopyDialog, setShowCopyDialog] = useState(false);
  const [copyTargetDays, setCopyTargetDays] = useState<number[]>([]);
  const [completionStates, setCompletionStates] = useState<Record<string, boolean>>({});

  const loadRoutines = async () => {
    setLoading(true);
    const fetched = await getRoutinesForDay(selectedDay);
    setRoutines(fetched.sort((a, b) => a.time.localeCompare(b.time)));
    
    // Load completion states for the most recent occurrence of the selected day
    // For today, use today. For other days, use the most recent past occurrence
    const today = new Date();
    const todayDay = today.getDay();
    let dateStr: string;
    
    if (selectedDay === todayDay) {
      // Use today
      dateStr = today.toISOString().split('T')[0];
    } else {
      // Find most recent past occurrence of this day
      const checkDate = new Date(today);
      const diff = selectedDay - todayDay;
      if (diff > 0) {
        // Day is later in the week (e.g., today is Mon, selected is Wed)
        // Go back to last week
        checkDate.setDate(checkDate.getDate() - (7 - diff));
      } else {
        // Day is earlier in the week (e.g., today is Wed, selected is Mon)
        // Go back by the difference
        checkDate.setDate(checkDate.getDate() + diff);
      }
      dateStr = checkDate.toISOString().split('T')[0];
    }
    
    const states: Record<string, boolean> = {};
    for (const routine of fetched) {
      states[routine.id] = await isRoutineCompletedOnDate(routine.id, dateStr);
    }
    setCompletionStates(states);
    
    // Load combined streak
    const streak = await getCombinedStreak();
    setCombinedStreak(streak);
    
    setLoading(false);
  };

  useEffect(() => {
    loadRoutines();
  }, [refreshTrigger, selectedDay]);

  const handleComplete = async (routine: Routine) => {
    const isCompleted = completionStates[routine.id];
    
    if (isCompleted) {
      // Already completed - don't allow double completion
      return;
    }
    
    // Get the date string for the most recent occurrence of selected day
    const today = new Date();
    const todayDay = today.getDay();
    let dateStr: string;
    
    if (selectedDay === todayDay) {
      dateStr = today.toISOString().split('T')[0];
    } else {
      const checkDate = new Date(today);
      const diff = selectedDay - todayDay;
      if (diff > 0) {
        checkDate.setDate(checkDate.getDate() - (7 - diff));
      } else {
        checkDate.setDate(checkDate.getDate() + diff);
      }
      dateStr = checkDate.toISOString().split('T')[0];
    }
    
    // Only allow completion for today or past days (prevent cheating)
    const targetDate = new Date(dateStr);
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    targetDate.setHours(0, 0, 0, 0);
    
    if (targetDate > todayDate) {
      // Future date - don't allow completion
      return;
    }
    
    const updated = await completeRoutine(routine.id, dateStr);
    if (updated) {
      setCompletionStates(prev => ({ ...prev, [routine.id]: true }));
      // Reload routines to update streaks
      await loadRoutines();
    }
  };

  const handleDelete = async (id: string) => {
    await deleteRoutine(id);
    await loadRoutines();
    await rescheduleNotifications();
  };


  // Copy routines from selected day to multiple target days
  const handleCopyRoutines = async () => {
    if (copyTargetDays.length === 0) return;
    
    const sourceDayNum = selectedDay;
    
    // Get all routines that are active on the source day
    const routinesToCopy = routines;
    
    if (routinesToCopy.length === 0) {
      setShowCopyDialog(false);
      return;
    }
    
    // For each target day, create a new routine instance (deep clone with new ID)
    // This ensures each day has its own independent routine that can be deleted separately
    for (const targetDay of copyTargetDays) {
      for (const routine of routinesToCopy) {
        // Check if a routine with the same name already exists for this target day
        const existingRoutines = await getRoutinesForDay(targetDay);
        const alreadyExists = existingRoutines.some(
          r => r.name === routine.name && r.time === routine.time
        );
        
        if (!alreadyExists) {
          // Create a new routine instance for this specific day only
          await addRoutine({
            name: routine.name,
            icon: routine.icon,
            time: routine.time,
            enabled: routine.enabled,
            selectedDays: [targetDay], // Each copy belongs to exactly one day
          });
        }
      }
    }
    
    // Reschedule notifications after copying
    await rescheduleNotifications();
    await loadRoutines(); // Refresh list
    setShowCopyDialog(false);
    setCopyTargetDays([]);
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const h = parseInt(hours);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  if (loading) {
    return (
      <div className="p-4 space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-20 bg-secondary animate-pulse rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6 animate-fade-in">
      {/* Combined Streak Header */}
      <div className="flex items-center gap-3">
        <div className={cn(
          "p-3 rounded-xl",
          combinedStreak > 0 ? "bg-primary/20 animate-glow" : "bg-secondary"
        )}>
          <Flame className={cn(
            "w-6 h-6",
            combinedStreak > 0 ? "text-primary" : "text-muted-foreground"
          )} />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Combined Streak</p>
          <p className="text-2xl font-bold font-mono">
            {combinedStreak} <span className="text-sm text-muted-foreground">days</span>
          </p>
        </div>
      </div>

      {/* Day Selector */}
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4">
        {DAY_LABELS.map((label, dayIndex) => (
          <button
            key={dayIndex}
            onClick={() => setSelectedDay(dayIndex)}
            className={cn(
              "px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
              selectedDay === dayIndex
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Day Header */}
      <div>
        <h2 className="text-sm font-medium text-muted-foreground">
          Your routines for {DAY_FULL_LABELS[selectedDay]}
        </h2>
      </div>

      {/* Routines List */}
      {routines.length === 0 ? (
        <div className="text-center py-12">
          <Flame className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No routines for {DAY_FULL_LABELS[selectedDay]}</h3>
          <p className="text-muted-foreground text-sm mb-4">
            Add routines to build consistent habits on this day.
          </p>
          <Button onClick={() => onAddRoutine(selectedDay)}>
            <Plus className="w-4 h-4 mr-2" />
            Add Routine
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {routines.map((routine, index) => {
            const isCompleted = completionStates[routine.id] || false;
            
            return (
              <div
                key={routine.id}
                className={cn(
                  "bg-card border border-border rounded-lg p-4 transition-all",
                  "animate-slide-in-right",
                  !routine.enabled && "opacity-50"
                )}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <div className="flex items-center gap-4">
                  {/* Icon */}
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center text-2xl",
                    "bg-secondary"
                  )}>
                    {routine.icon}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium">{routine.name}</h3>
                    <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                      <span className="text-xs">🕐</span>
                      <span>{formatTime(routine.time)}</span>
                    </div>
                  </div>

                  {/* Streak */}
                  <div className="flex items-center gap-1">
                    <Flame className={cn(
                      "w-4 h-4",
                      routine.currentStreak > 0 ? "text-primary" : "text-muted-foreground"
                    )} />
                    <span className={cn(
                      "font-mono font-bold text-sm",
                      routine.currentStreak > 0 ? "text-primary" : "text-muted-foreground"
                    )}>
                      {routine.currentStreak}
                    </span>
                  </div>

                  {/* Complete Button */}
                  <button
                    onClick={() => handleComplete(routine)}
                    disabled={isCompleted || !routine.enabled}
                    className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center transition-all",
                      isCompleted
                        ? "bg-primary"
                        : "bg-secondary hover:bg-secondary/80",
                      (!routine.enabled || isCompleted) && "cursor-not-allowed opacity-50"
                    )}
                  >
                    {isCompleted ? (
                      <Check className="w-5 h-5 text-primary-foreground" />
                    ) : (
                      <div className="w-4 h-4 border-2 border-foreground rounded" />
                    )}
                  </button>

                  {/* Actions Menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem 
                        onClick={() => handleDelete(routine.id)}
                        className="text-destructive"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Routine Button */}
      {routines.length > 0 && (
        <Button 
          onClick={() => onAddRoutine(selectedDay)} 
          className="w-full"
          size="lg"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Routine
        </Button>
      )}

      {/* Copy this day's routines Button */}
      {routines.length > 0 && (
        <Button 
          onClick={() => setShowCopyDialog(true)} 
          variant="secondary"
          className="w-full"
          size="lg"
        >
          <Calendar className="w-4 h-4 mr-2" />
          Copy this day's routines
        </Button>
      )}

      {/* Copy Routines Dialog */}
      <Dialog open={showCopyDialog} onOpenChange={setShowCopyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy Routines</DialogTitle>
            <DialogDescription>
              Copy routines from {DAY_FULL_LABELS[selectedDay]} to selected days. Existing routines on target days will be preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Copy to days:</label>
              <div className="grid grid-cols-2 gap-2">
                {DAY_LABELS.map((label, dayIndex) => {
                  if (dayIndex === selectedDay) return null; // Skip source day
                  const isChecked = copyTargetDays.includes(dayIndex);
                  return (
                    <div key={dayIndex} className="flex items-center space-x-2">
                      <Checkbox
                        id={`day-${dayIndex}`}
                        checked={isChecked}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setCopyTargetDays([...copyTargetDays, dayIndex]);
                          } else {
                            setCopyTargetDays(copyTargetDays.filter(d => d !== dayIndex));
                          }
                        }}
                      />
                      <label
                        htmlFor={`day-${dayIndex}`}
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                      >
                        {DAY_FULL_LABELS[dayIndex]}
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowCopyDialog(false);
              setCopyTargetDays([]);
            }}>
              Cancel
            </Button>
            <Button 
              onClick={handleCopyRoutines}
              disabled={copyTargetDays.length === 0}
            >
              Copy Routines
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
