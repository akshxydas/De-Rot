import { useState, useEffect } from 'react';
import { Bell, X, Clock, Skull } from 'lucide-react';
import { 
  ActiveNotification, 
  getActiveNotifications, 
  setNotificationUpdateCallback,
  dismissNotification,
  handleSnooze,
  stopAlarm
} from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function NotificationOverlay() {
  const [notifications, setNotifications] = useState<ActiveNotification[]>([]);
  const [showToxic, setShowToxic] = useState(false);
  const [toxicMessage, setToxicMessage] = useState('');

  useEffect(() => {
    setNotifications(getActiveNotifications());
    setNotificationUpdateCallback(setNotifications);
    
    return () => {
      setNotificationUpdateCallback(null);
    };
  }, []);

  const handleDismiss = async (id: string) => {
    await dismissNotification(id);
  };

  const handleSnoozeClick = async (id: string, minutes: number) => {
    const result = await handleSnooze(id, minutes);
    if (result.showToxic && result.toxicMessage) {
      setToxicMessage(result.toxicMessage);
      setShowToxic(true);
      
      // Vibrate if available
      if ('vibrate' in navigator) {
        navigator.vibrate([100, 50, 100, 50, 200]);
      }
    }
  };

  if (notifications.length === 0 && !showToxic) return null;

  return (
    <>
      {/* Toxic Message Overlay */}
      {showToxic && (
        <div className="fixed inset-0 bg-toxic/95 z-[100] flex items-center justify-center p-6 animate-shake">
          <div className="text-center">
            <Skull className="w-20 h-20 text-toxic-foreground mx-auto mb-6 animate-pulse" />
            <p className="text-2xl font-bold text-toxic-foreground leading-relaxed">
              {toxicMessage}
            </p>
            <p className="text-toxic-foreground/70 text-sm mt-4">
              You've snoozed this reminder too many times!
            </p>
            <button
              onClick={() => setShowToxic(false)}
              className="mt-8 text-toxic-foreground/70 text-sm underline"
            >
              I understand, I'll do it now
            </button>
          </div>
        </div>
      )}

      {/* Notification Cards */}
      <div className="fixed bottom-20 left-4 right-4 z-50 space-y-2">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className={cn(
              "bg-card border rounded-lg p-4 shadow-lg animate-slide-up",
              notification.type === 'routine' ? "border-primary" : "border-accent"
            )}
          >
            <div className="flex items-start gap-3">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0",
                notification.type === 'routine' ? "bg-primary/20" : "bg-accent/20"
              )}>
                <Bell className={cn(
                  "w-5 h-5",
                  notification.type === 'routine' ? "text-primary" : "text-accent"
                )} />
              </div>
              
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-sm">{notification.title}</h4>
                <p className="text-sm text-muted-foreground mt-1">{notification.body}</p>
                
                {notification.snoozeCount > 0 && (
                  <p className="text-xs text-destructive mt-1">
                    Snoozed {notification.snoozeCount} time{notification.snoozeCount > 1 ? 's' : ''}
                  </p>
                )}
                
              <div className="flex gap-2 mt-3">
                  {notification.type !== 'routine' && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSnoozeClick(notification.id, 5)}
                        className="flex-1"
                      >
                        <Clock className="w-3 h-3 mr-1" />
                        5 min
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSnoozeClick(notification.id, 10)}
                        className="flex-1"
                      >
                        <Clock className="w-3 h-3 mr-1" />
                        10 min
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => handleDismiss(notification.id)}
                    className={notification.type === 'routine' ? 'w-full' : 'flex-1'}
                  >
                    Done
                  </Button>
                </div>
              </div>

              <button
                onClick={() => {
                  stopAlarm();
                  handleDismiss(notification.id);
                }}
                className="text-muted-foreground hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
