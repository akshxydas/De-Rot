import { useState, useEffect } from 'react';
import { Skull } from 'lucide-react';
import { getPendingToxicEvents, acknowledgeToxicEvent, ToxicEvent } from '@/lib/toxicMode';

export function ToxicScreen() {
  const [events, setEvents] = useState<ToxicEvent[]>([]);
  const [currentEventIndex, setCurrentEventIndex] = useState(0);

  // Load events only on mount - no re-polling
  useEffect(() => {
    const pendingEvents = getPendingToxicEvents();
    setEvents(pendingEvents);
    
    // Reset to first event if current index is invalid
    if (pendingEvents.length > 0 && currentEventIndex >= pendingEvents.length) {
      setCurrentEventIndex(0);
    }
  }, []); // Only run on mount

  // Vibrate once when events appear
  useEffect(() => {
    if (events.length > 0 && 'vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 300]);
    }
  }, [events.length]);

  // Show screen only if there are pending events
  if (events.length === 0) return null;

  const currentEvent = events[currentEventIndex];
  if (!currentEvent) return null;

  const handleDismiss = () => {
    // Mark current event as acknowledged IMMEDIATELY
    acknowledgeToxicEvent(currentEvent.id);

    // Get remaining unacknowledged events
    const remainingEvents = getPendingToxicEvents();
    
    if (remainingEvents.length > 0) {
      // Move to first remaining event
      setCurrentEventIndex(0);
      setEvents(remainingEvents);
    } else {
      // All events acknowledged - clear screen completely
      setEvents([]);
      setCurrentEventIndex(0);
    }
  };

  return (
    <div className="fixed inset-0 bg-toxic/95 z-[100] flex items-center justify-center p-6 animate-shake">
      <div className="text-center max-w-md">
        <Skull className="w-24 h-24 text-toxic-foreground mx-auto mb-6 animate-pulse" />
        
        <div className="mb-4">
          <p className="text-xs text-toxic-foreground/70 uppercase tracking-wider mb-2">
            {currentEvent.type === 'skippedTask' ? 'TASK SKIPPED' : 'ROUTINE SKIPPED'}
          </p>
          <p className="text-sm text-toxic-foreground/80 mb-4">
            {currentEvent.type === 'skippedTask' ? `"${currentEvent.entityName}"` : `"${currentEvent.entityName}"`}
          </p>
        </div>

        <p className="text-2xl font-bold text-toxic-foreground leading-relaxed mb-8">
          {currentEvent.message}
        </p>

        {events.length > 1 && (
          <p className="text-sm text-toxic-foreground/60 mb-4">
            {currentEventIndex + 1} of {events.length} skipped items
          </p>
        )}

        <button
          onClick={handleDismiss}
          className="px-8 py-3 bg-toxic-foreground/20 hover:bg-toxic-foreground/30 text-toxic-foreground font-bold rounded-lg transition-all uppercase tracking-wider text-sm"
        >
          I understand
        </button>
      </div>
    </div>
  );
}
