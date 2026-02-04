import { useState, useEffect } from 'react';
import { Check, Clock, Trash2, Edit2, Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Task, getTasksByDate, updateTask, deleteTask } from '@/lib/storage';
import { getLocalDateString, rescheduleNotifications } from '@/lib/notifications';
import { Button } from '@/components/ui/button';

interface TaskListProps {
  selectedDate: Date;
  refreshTrigger: number;
  onEditTask: (task: Task) => void;
}

export function TaskList({ selectedDate, refreshTrigger, onEditTask }: TaskListProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const dateStr = getLocalDateString(selectedDate);

  const loadTasks = async () => {
    setLoading(true);
    const fetchedTasks = await getTasksByDate(dateStr);
    setTasks(fetchedTasks.sort((a, b) => {
      if (!a.time) return 1;
      if (!b.time) return -1;
      return a.time.localeCompare(b.time);
    }));
    setLoading(false);
  };

  useEffect(() => {
    loadTasks();
  }, [dateStr, refreshTrigger]);

  const handleToggleComplete = async (task: Task) => {
    const updated = await updateTask({
      ...task,
      completed: !task.completed,
      completedAt: !task.completed ? new Date().toISOString() : undefined,
    });
    setTasks(prev => prev.map(t => t.id === updated.id ? updated : t));
    // Reschedule notifications after task completion change
    await rescheduleNotifications();
  };

  const handleDelete = async (id: string) => {
    await deleteTask(id);
    setTasks(prev => prev.filter(t => t.id !== id));
    // Reschedule notifications after task deletion
    await rescheduleNotifications();
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const h = parseInt(hours);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const isToday = selectedDate.toDateString() === new Date().toDateString();
  const isPast = selectedDate < new Date(new Date().toDateString());

  if (loading) {
    return (
      <div className="p-4 space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-20 bg-secondary animate-pulse rounded-lg" />
        ))}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="p-8 text-center">
        <div className="text-muted-foreground text-lg mb-2">No tasks scheduled</div>
        <p className="text-sm text-muted-foreground/70">
          {isToday ? "Add a task to start being productive!" : "This day is clear."}
        </p>
      </div>
    );
  }

  const completedCount = tasks.filter(t => t.completed).length;
  const progress = (completedCount / tasks.length) * 100;

  return (
    <div className="p-4 space-y-4 animate-fade-in">
      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Progress</span>
          <span className="font-mono text-primary">{completedCount}/{tasks.length}</span>
        </div>
        <div className="h-2 bg-secondary rounded-full overflow-hidden">
          <div 
            className="h-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Task list */}
      <div className="space-y-3">
        {tasks.map((task, index) => (
          <div
            key={task.id}
            className={cn(
              "bg-card border border-border rounded-lg p-4 transition-all duration-300",
              "animate-slide-in-right",
              task.completed && "opacity-60"
            )}
            style={{ animationDelay: `${index * 50}ms` }}
          >
            <div className="flex items-start gap-3">
              {/* Checkbox */}
              <button
                onClick={() => handleToggleComplete(task)}
                className={cn(
                  "w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all",
                  "shrink-0 mt-0.5",
                  task.completed 
                    ? "bg-primary border-primary" 
                    : "border-muted-foreground hover:border-primary"
                )}
              >
                {task.completed && <Check className="w-4 h-4 text-primary-foreground" />}
              </button>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <h3 className={cn(
                  "font-medium transition-all",
                  task.completed && "line-through text-muted-foreground"
                )}>
                  {task.title}
                </h3>
                
                {task.description && (
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                    {task.description}
                  </p>
                )}

                <div className="flex items-center gap-3 mt-2">
                  {task.time && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      {formatTime(task.time)}
                    </span>
                  )}
                  
                  {task.reminders.length > 0 && (
                    <span className="flex items-center gap-1 text-xs text-primary">
                      <Bell className="w-3 h-3" />
                      {task.reminders.length} reminder{task.reminders.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={() => onEditTask(task)}
                >
                  <Edit2 className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={() => handleDelete(task.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
