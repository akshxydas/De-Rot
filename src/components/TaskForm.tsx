import { useState, useEffect } from 'react';
import { X, Bell, BellOff, Clock } from 'lucide-react';
import { Task, ReminderType, CustomReminder, addTask, updateTask } from '@/lib/storage';
import { getLocalDateString, rescheduleNotifications } from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface TaskFormProps {
  task?: Task | null;
  selectedDate: Date;
  onClose: () => void;
  onSave: () => void;
}

const QUICK_REMINDER_OPTIONS: { value: ReminderType; label: string }[] = [
  { value: '1day', label: '1 day before' },
  { value: '1hour', label: '1 hour before' },
];

export function TaskForm({ task, selectedDate, onClose, onSave }: TaskFormProps) {
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  // Use local date string to avoid timezone issues
  const [date, setDate] = useState(task?.date || getLocalDateString(selectedDate));
  const [time, setTime] = useState(task?.time || '');
  const [reminders, setReminders] = useState<ReminderType[]>(
    task?.reminders?.filter(r => r !== 'atTime') || []
  );
  const [customReminder, setCustomReminder] = useState<CustomReminder | undefined>(
    task?.customReminder
  );
  const [customReminderDays, setCustomReminderDays] = useState<string>(
    task?.customReminder?.days.toString() || '0'
  );
  const [customReminderHours, setCustomReminderHours] = useState<string>(
    task?.customReminder?.hours.toString() || '0'
  );
  const [customReminderMinutes, setCustomReminderMinutes] = useState<string>(
    task?.customReminder?.minutes.toString() || '0'
  );
  const [saving, setSaving] = useState(false);
  const [reminderErrors, setReminderErrors] = useState<string[]>([]);
  // Track if user has interacted with custom reminder fields
  const [hasInteractedWithCustomReminder, setHasInteractedWithCustomReminder] = useState<boolean>(
    !!task?.customReminder // If editing existing task with custom reminder, consider it interacted
  );

  const hasTime = !!time;

  // Validate custom reminder when values change
  useEffect(() => {
    const errors: string[] = [];
    
    if (!hasTime && (reminders.length > 0 || customReminder)) {
      errors.push('Time must be set to use reminders');
    }
    
    // Only validate custom reminder if user has interacted with it AND has non-zero values
    if (hasInteractedWithCustomReminder) {
      const days = parseInt(customReminderDays) || 0;
      const hours = parseInt(customReminderHours) || 0;
      const minutes = parseInt(customReminderMinutes) || 0;
      
      // If all are zero, treat as "no custom reminder" - no validation needed
      if (days === 0 && hours === 0 && minutes === 0) {
        // User interacted but set all zeros - this is valid, just means no custom reminder
        // No error needed
      } else {
        // User has set non-zero values - validate them
        if (days < 0 || hours < 0 || minutes < 0) {
          errors.push('Reminder offset cannot be negative');
        } else if (hasTime) {
          // Validate that reminder time is not in the past
          const taskDateTime = new Date(`${date}T${time}`);
          const reminderOffsetMs = (days * 24 * 60 + hours * 60 + minutes) * 60 * 1000;
          const reminderTime = taskDateTime.getTime() - reminderOffsetMs;
          
          if (reminderTime <= Date.now()) {
            errors.push('Reminder time cannot be in the past');
          }
        }
      }
    }
    
    setReminderErrors(errors);
  }, [date, time, reminders, customReminderDays, customReminderHours, customReminderMinutes, hasTime, hasInteractedWithCustomReminder, customReminder]);

  const toggleReminder = (reminder: ReminderType) => {
    if (!hasTime) return; // Disabled if no time
    setReminders(prev => 
      prev.includes(reminder) 
        ? prev.filter(r => r !== reminder)
        : [...prev, reminder]
    );
  };

  const updateCustomReminder = (days: string, hours: string, minutes: string) => {
    // Mark that user has interacted with custom reminder fields
    setHasInteractedWithCustomReminder(true);
    
    setCustomReminderDays(days);
    setCustomReminderHours(hours);
    setCustomReminderMinutes(minutes);
    
    const d = parseInt(days) || 0;
    const h = parseInt(hours) || 0;
    const m = parseInt(minutes) || 0;
    
    if (d > 0 || h > 0 || m > 0) {
      setCustomReminder({ days: d, hours: h, minutes: m });
    } else {
      setCustomReminder(undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    
    // Don't allow saving if there are reminder validation errors
    if (reminderErrors.length > 0) return;

    setSaving(true);

    try {
      // Only save custom reminder if user has interacted with it AND it has non-zero values
      const shouldSaveCustomReminder = hasInteractedWithCustomReminder && customReminder;
      
      const taskData = {
        title: title.trim(),
        description: description.trim() || undefined,
        date,
        time: time || undefined,
        reminders: hasTime ? reminders : [], // Only save reminders if time is set
        customReminder: hasTime && shouldSaveCustomReminder ? customReminder : undefined,
      };

      if (task) {
        await updateTask({
          ...task,
          ...taskData,
        });
      } else {
        await addTask({
          ...taskData,
          completed: false,
        });
      }
      // Reschedule notifications after saving task
      await rescheduleNotifications();
      onSave();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 animate-fade-in">
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-xl font-bold">
            {task ? 'Edit Task' : 'New Task'}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-auto p-4 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="title">Task Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              className="text-lg"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Add details..."
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="time">Time (optional)</Label>
              <Input
                id="time"
                type="time"
                value={time}
                onChange={e => setTime(e.target.value)}
              />
            </div>
          </div>

          {/* Reminders */}
          <div className="space-y-3">
            <Label className="flex items-center gap-2">
              <Bell className="w-4 h-4" />
              Reminders
            </Label>
            
            {/* Default task-time reminder info */}
            {hasTime && (
              <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 flex items-center gap-2 text-sm">
                <Clock className="w-4 h-4 text-primary" />
                <span className="text-foreground">
                  You'll be reminded at the task time automatically
                </span>
              </div>
            )}
            
            {!hasTime && (
              <div className="p-3 rounded-lg border border-muted bg-muted/50 text-sm text-muted-foreground">
                Set a time to enable reminder options
              </div>
            )}
            
            {/* Quick reminder options */}
            {hasTime && (
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Quick reminders (optional)</Label>
                {QUICK_REMINDER_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => toggleReminder(option.value)}
                    className={cn(
                      "w-full flex items-center justify-between p-3 rounded-lg border transition-all",
                      reminders.includes(option.value)
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-muted-foreground",
                      !hasTime && "opacity-50 cursor-not-allowed"
                    )}
                    disabled={!hasTime}
                  >
                    <span className={cn(
                      reminders.includes(option.value) ? "text-foreground" : "text-muted-foreground"
                    )}>
                      {option.label}
                    </span>
                    {reminders.includes(option.value) ? (
                      <Bell className="w-4 h-4 text-primary" />
                    ) : (
                      <BellOff className="w-4 h-4 text-muted-foreground" />
                    )}
                  </button>
                ))}
              </div>
            )}
            
            {/* Custom reminder */}
            {hasTime && (
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Custom reminder (optional)</Label>
                <div className="p-3 rounded-lg border border-border space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="custom-days" className="text-xs text-muted-foreground">
                        Days
                      </Label>
                      <Input
                        id="custom-days"
                        type="number"
                        min="0"
                        value={customReminderDays}
                        onChange={e => {
                          const val = e.target.value;
                          if (val === '' || (!isNaN(Number(val)) && Number(val) >= 0)) {
                            updateCustomReminder(val, customReminderHours, customReminderMinutes);
                          }
                        }}
                        placeholder="0"
                        className="text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="custom-hours" className="text-xs text-muted-foreground">
                        Hours
                      </Label>
                      <Input
                        id="custom-hours"
                        type="number"
                        min="0"
                        max="23"
                        value={customReminderHours}
                        onChange={e => {
                          const val = e.target.value;
                          if (val === '' || (!isNaN(Number(val)) && Number(val) >= 0 && Number(val) <= 23)) {
                            updateCustomReminder(customReminderDays, val, customReminderMinutes);
                          }
                        }}
                        placeholder="0"
                        className="text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="custom-minutes" className="text-xs text-muted-foreground">
                        Minutes
                      </Label>
                      <Input
                        id="custom-minutes"
                        type="number"
                        min="0"
                        max="59"
                        value={customReminderMinutes}
                        onChange={e => {
                          const val = e.target.value;
                          if (val === '' || (!isNaN(Number(val)) && Number(val) >= 0 && Number(val) <= 59)) {
                            updateCustomReminder(customReminderDays, customReminderHours, val);
                          }
                        }}
                        placeholder="0"
                        className="text-sm"
                      />
                    </div>
                  </div>
                  {(customReminderDays !== '0' || customReminderHours !== '0' || customReminderMinutes !== '0') && (
                    <p className="text-xs text-muted-foreground">
                      Reminder will be sent {customReminderDays !== '0' ? `${customReminderDays} day${customReminderDays !== '1' ? 's' : ''} ` : ''}
                      {customReminderHours !== '0' ? `${customReminderHours} hour${customReminderHours !== '1' ? 's' : ''} ` : ''}
                      {customReminderMinutes !== '0' ? `${customReminderMinutes} minute${customReminderMinutes !== '1' ? 's' : ''} ` : ''}
                      before the task time
                    </p>
                  )}
                </div>
              </div>
            )}
            
            {/* Validation errors */}
            {reminderErrors.length > 0 && (
              <div className="p-3 rounded-lg border border-destructive/50 bg-destructive/10">
                {reminderErrors.map((error, idx) => (
                  <p key={idx} className="text-sm text-destructive">
                    {error}
                  </p>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <Button
            onClick={handleSubmit}
            disabled={!title.trim() || saving || reminderErrors.length > 0}
            className="w-full"
            size="lg"
          >
            {saving ? 'Saving...' : task ? 'Update Task' : 'Create Task'}
          </Button>
        </div>
      </div>
    </div>
  );
}
