import { CalendarDays, Flame, Sparkles, Skull, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TabType = 'calendar' | 'routines' | 'free' | 'toxic' | 'settings';

interface BottomNavProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const TABS: { id: TabType; icon: typeof CalendarDays; label: string }[] = [
  { id: 'calendar', icon: CalendarDays, label: 'Tasks' },
  { id: 'routines', icon: Flame, label: 'Routines' },
  { id: 'free', icon: Sparkles, label: 'Free' },
  { id: 'toxic', icon: Skull, label: 'Toxic' },
  { id: 'settings', icon: Settings, label: 'Settings' },
];

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-border safe-area-bottom">
      <div className="flex items-center justify-around py-2">
        {TABS.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => onTabChange(id)}
            className={cn(
              "flex flex-col items-center gap-1 px-4 py-2 rounded-lg transition-all",
              "active:scale-95",
              activeTab === id
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className={cn(
              "w-5 h-5 transition-all",
              activeTab === id && id === 'toxic' && "text-toxic",
              activeTab === id && id !== 'toxic' && "text-primary"
            )} />
            <span className="text-xs font-medium">{label}</span>
            {activeTab === id && (
              <div className={cn(
                "absolute -bottom-0 w-8 h-0.5 rounded-full",
                id === 'toxic' ? "bg-toxic" : "bg-primary"
              )} />
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
