import { useState, useEffect } from 'react';
import { initDB, getProfile, Task } from '@/lib/storage';
import { initNotifications, handleSnooze, dismissNotification } from '@/lib/notifications';
import { startToxicModeChecker } from '@/lib/toxicMode';
import { ProfileSetup } from '@/components/ProfileSetup';
import { Calendar } from '@/components/Calendar';
import { TaskList } from '@/components/TaskList';
import { TaskForm } from '@/components/TaskForm';
import { RoutinesList } from '@/components/RoutinesList';
import { RoutineForm } from '@/components/RoutineForm';
import { ImFreeMode } from '@/components/ImFreeMode';
import { ToxicMode } from '@/components/ToxicMode';
import { Settings } from '@/components/Settings';
import { BottomNav, TabType } from '@/components/BottomNav';
import { NotificationOverlay } from '@/components/NotificationOverlay';
import { ToxicScreen } from '@/components/ToxicScreen';

export default function Index() {
  const [loading, setLoading] = useState(true);
  const [profileComplete, setProfileComplete] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('calendar');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showRoutineForm, setShowRoutineForm] = useState(false);
  const [routineFormDefaultDay, setRoutineFormDefaultDay] = useState<number | undefined>(undefined);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    const init = async () => {
      await initDB();
      const profile = await getProfile();
      setProfileComplete(profile?.setupComplete ?? false);
      
      // Initialize notification system for reminders
      await initNotifications();
      
      // Start toxic mode checker (checks for skipped tasks/routines)
      startToxicModeChecker();
      
      // Listen for service worker messages
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', async (event) => {
          if (event.data.type === 'SNOOZE_NOTIFICATION') {
            await handleSnooze(event.data.notificationId, event.data.minutes);
          } else if (event.data.type === 'DISMISS_NOTIFICATION') {
            await dismissNotification(event.data.notificationId);
          }
        });
      }
      
      setLoading(false);
    };
    init();
  }, []);

  const handleProfileComplete = () => {
    setProfileComplete(true);
  };

  const handleResetProfile = () => {
    setProfileComplete(false);
    setActiveTab('calendar');
  };

  const handleTaskSave = () => {
    setShowTaskForm(false);
    setEditingTask(null);
    setRefreshTrigger(t => t + 1);
  };

  const handleRoutineSave = () => {
    setShowRoutineForm(false);
    setRefreshTrigger(t => t + 1);
  };

  const handleEditTask = (task: Task) => {
    setEditingTask(task);
    setShowTaskForm(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!profileComplete) {
    return <ProfileSetup onComplete={handleProfileComplete} />;
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Toxic Screen - blocks interaction until dismissed */}
      <ToxicScreen />

      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border">
        <div className="px-4 py-3">
          <h1 className="text-lg font-bold tracking-wider">
            {activeTab === 'calendar' && 'TASKS'}
            {activeTab === 'routines' && 'ROUTINES'}
            {activeTab === 'free' && "I'M FREE"}
            {activeTab === 'toxic' && 'TOXIC MODE'}
            {activeTab === 'settings' && 'SETTINGS'}
          </h1>
        </div>
      </header>

      {/* Content */}
      <main>
        {activeTab === 'calendar' && (
          <div>
            <Calendar
              selectedDate={selectedDate}
              onDateSelect={setSelectedDate}
              onAddTask={() => setShowTaskForm(true)}
            />
            <div className="border-t border-border">
              <div className="px-4 py-3">
                <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">
                  {selectedDate.toLocaleDateString('en-US', { 
                    weekday: 'long', 
                    month: 'long', 
                    day: 'numeric' 
                  })}
                </h2>
              </div>
              <TaskList
                selectedDate={selectedDate}
                refreshTrigger={refreshTrigger}
                onEditTask={handleEditTask}
              />
            </div>
          </div>
        )}

        {activeTab === 'routines' && (
          <RoutinesList
            onAddRoutine={(selectedDay) => {
              setRoutineFormDefaultDay(selectedDay);
              setShowRoutineForm(true);
            }}
            refreshTrigger={refreshTrigger}
          />
        )}

        {activeTab === 'free' && <ImFreeMode />}

        {activeTab === 'toxic' && <ToxicMode />}

        {activeTab === 'settings' && <Settings onResetProfile={handleResetProfile} />}
      </main>

      {/* Bottom Navigation */}
      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Task Form Modal */}
      {showTaskForm && (
        <TaskForm
          task={editingTask}
          selectedDate={selectedDate}
          onClose={() => {
            setShowTaskForm(false);
            setEditingTask(null);
          }}
          onSave={handleTaskSave}
        />
      )}

      {/* Routine Form Modal */}
      {showRoutineForm && (
        <RoutineForm
          onClose={() => {
            setShowRoutineForm(false);
            setRoutineFormDefaultDay(undefined);
          }}
          onSave={handleRoutineSave}
          defaultSelectedDay={routineFormDefaultDay}
        />
      )}

      {/* Notification Overlay with Snooze */}
      <NotificationOverlay />
    </div>
  );
}
