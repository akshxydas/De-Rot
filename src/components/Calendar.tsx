import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Task, getTasksByDate } from '@/lib/storage';
import { getLocalDateString } from '@/lib/notifications';
import { Button } from '@/components/ui/button';

interface CalendarProps {
  selectedDate: Date;
  onDateSelect: (date: Date) => void;
  onAddTask: () => void;
}

export function Calendar({ selectedDate, onDateSelect, onAddTask }: CalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date(selectedDate));
  const [taskCounts, setTaskCounts] = useState<Record<string, { total: number; completed: number }>>({});

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();

    const days: (Date | null)[] = [];
    
    // Add empty cells for days before the first day of month
    for (let i = 0; i < startingDay; i++) {
      days.push(null);
    }
    
    // Add all days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }
    
    return days;
  };

  const days = getDaysInMonth(currentMonth);
  const weekDays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  const goToPreviousMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const formatMonth = (date: Date) => {
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const isToday = (date: Date) => {
    const today = new Date();
    return date.toDateString() === today.toDateString();
  };

  const isSelected = (date: Date) => {
    return date.toDateString() === selectedDate.toDateString();
  };

  // Load task counts for visible month
  useEffect(() => {
    const loadTaskCounts = async () => {
      const counts: Record<string, { total: number; completed: number }> = {};
      
      for (const day of days) {
        if (day) {
          const dateStr = getLocalDateString(day);
          const tasks = await getTasksByDate(dateStr);
          if (tasks.length > 0) {
            counts[dateStr] = {
              total: tasks.length,
              completed: tasks.filter(t => t.completed).length,
            };
          }
        }
      }
      
      setTaskCounts(counts);
    };

    loadTaskCounts();
  }, [currentMonth]);

  const getTaskIndicator = (date: Date) => {
    const dateStr = getLocalDateString(date);
    const count = taskCounts[dateStr];
    if (!count) return null;

    const allCompleted = count.completed === count.total;
    
    return (
      <div className="flex gap-0.5 mt-1 justify-center">
        {Array.from({ length: Math.min(count.total, 4) }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "w-1.5 h-1.5 rounded-full",
              allCompleted ? "bg-primary" : i < count.completed ? "bg-primary" : "bg-muted-foreground/50"
            )}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="p-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={goToPreviousMonth}
          className="p-2 hover:bg-secondary rounded-lg transition-colors"
        >
          <ChevronLeft className="w-5 h-5 text-muted-foreground" />
        </button>
        
        <h2 className="text-xl font-bold uppercase tracking-wider">
          {formatMonth(currentMonth)}
        </h2>
        
        <button
          onClick={goToNextMonth}
          className="p-2 hover:bg-secondary rounded-lg transition-colors"
        >
          <ChevronRight className="w-5 h-5 text-muted-foreground" />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 mb-2">
        {weekDays.map(day => (
          <div
            key={day}
            className="text-center text-xs font-mono text-muted-foreground py-2"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1">
        {days.map((day, index) => (
          <button
            key={index}
            onClick={() => day && onDateSelect(day)}
            disabled={!day}
            className={cn(
              "aspect-square p-1 rounded-lg transition-all duration-200 relative",
              "flex flex-col items-center justify-start pt-2",
              !day && "invisible",
              day && isSelected(day) && "bg-primary text-primary-foreground glow-streak",
              day && isToday(day) && !isSelected(day) && "border-2 border-primary",
              day && !isSelected(day) && !isToday(day) && "hover:bg-secondary",
              day && "active:scale-95"
            )}
          >
            {day && (
              <>
                <span className={cn(
                  "text-sm font-medium",
                  isSelected(day) && "font-bold"
                )}>
                  {day.getDate()}
                </span>
                {getTaskIndicator(day)}
              </>
            )}
          </button>
        ))}
      </div>

      {/* Quick add button */}
      <Button
        onClick={onAddTask}
        className="w-full mt-6 gap-2"
        size="lg"
      >
        <Plus className="w-5 h-5" />
        Add Task for {selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
      </Button>
    </div>
  );
}
