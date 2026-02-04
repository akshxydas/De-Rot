import { useState } from 'react';
import { X } from 'lucide-react';
import { addRoutine } from '@/lib/storage';
import { rescheduleNotifications } from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface RoutineFormProps {
  onClose: () => void;
  onSave: () => void;
  defaultSelectedDay?: number; // Day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
}

const ROUTINE_ICONS = [
  { icon: '🌅', label: 'Wake Up' },
  { icon: '📚', label: 'Study' },
  { icon: '🏋️', label: 'Gym' },
  { icon: '🧘', label: 'Meditation' },
  { icon: '💤', label: 'Sleep' },
  { icon: '🥗', label: 'Healthy Eating' },
  { icon: '💧', label: 'Hydration' },
  { icon: '📝', label: 'Journal' },
  { icon: '🚶', label: 'Walk' },
  { icon: '📖', label: 'Read' },
  { icon: '🎯', label: 'Focus' },
  { icon: '🎨', label: 'Creative' },
];

// Day of week labels (0=Sunday, 1=Monday, ..., 6=Saturday)
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function RoutineForm({ onClose, onSave, defaultSelectedDay }: RoutineFormProps) {
  const [name, setName] = useState('');
  const [time, setTime] = useState('08:00');
  const [selectedIcon, setSelectedIcon] = useState('🌅');
  // selectedDays: array of day numbers (0=Sunday, 1=Monday, ..., 6=Saturday)
  // Default to the provided day, or today if not provided, or all days for backward compatibility
  const initialDay = defaultSelectedDay !== undefined 
    ? defaultSelectedDay 
    : new Date().getDay();
  const [selectedDays, setSelectedDays] = useState<number[]>([initialDay]);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);

    try {
      await addRoutine({
        name: name.trim(),
        icon: selectedIcon,
        time,
        enabled: true,
        selectedDays: selectedDays.length === 7 ? undefined : selectedDays, // Store only if not all days
      });
      // Reschedule notifications after saving routine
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
          <h2 className="text-xl font-bold">New Routine</h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-auto p-4 space-y-6">
          {/* Icon picker */}
          <div className="space-y-3">
            <Label>Choose an Icon</Label>
            <div className="grid grid-cols-6 gap-2">
              {ROUTINE_ICONS.map(({ icon, label }) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => {
                    setSelectedIcon(icon);
                    if (!name) setName(label);
                  }}
                  className={cn(
                    "aspect-square rounded-xl text-2xl flex items-center justify-center transition-all",
                    selectedIcon === icon
                      ? "bg-primary glow-streak scale-110"
                      : "bg-secondary hover:bg-secondary/80"
                  )}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Routine Name *</Label>
            <Input
              id="name"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g., Morning Workout"
              className="text-lg"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="time">Time</Label>
            <Input
              id="time"
              type="time"
              value={time}
              onChange={e => setTime(e.target.value)}
              className="text-lg"
            />
            <p className="text-xs text-muted-foreground">
              You'll be reminded at this time on selected days
            </p>
          </div>

          {/* Day selection */}
          <div className="space-y-3">
            <Label>Days of Week</Label>
            <div className="flex flex-wrap gap-2">
              {DAY_LABELS.map((label, dayIndex) => {
                const isSelected = selectedDays.includes(dayIndex);
                return (
                  <button
                    key={dayIndex}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        // Remove day if already selected (but keep at least one day)
                        if (selectedDays.length > 1) {
                          setSelectedDays(selectedDays.filter(d => d !== dayIndex));
                        }
                      } else {
                        // Add day
                        setSelectedDays([...selectedDays, dayIndex].sort());
                      }
                    }}
                    className={cn(
                      "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              Select which days this routine should be active
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <Button
            onClick={handleSubmit}
            disabled={!name.trim() || saving}
            className="w-full"
            size="lg"
          >
            {saving ? 'Creating...' : 'Create Routine'}
          </Button>
        </div>
      </div>
    </div>
  );
}
