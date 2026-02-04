import { useState, useEffect } from 'react';
import { Skull, Volume2, VolumeX, AlertTriangle, Flame } from 'lucide-react';
import { getProfile, saveProfile, getRandomToxicMessage, checkBrokenStreaks } from '@/lib/storage';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export function ToxicMode() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [brokenStreaks, setBrokenStreaks] = useState<string[]>([]);
  const [showMessage, setShowMessage] = useState(false);
  const [currentMessage, setCurrentMessage] = useState('');

  useEffect(() => {
    loadSettings();
    checkStreaks();
  }, []);

  const loadSettings = async () => {
    const profile = await getProfile();
    setEnabled(profile?.toxicModeEnabled ?? false);
    setLoading(false);
  };

  const checkStreaks = async () => {
    const broken = await checkBrokenStreaks();
    setBrokenStreaks(broken);
    
    if (broken.length > 0) {
      const profile = await getProfile();
      if (profile?.toxicModeEnabled) {
        triggerToxicMessage('brokenStreak');
      }
    }
  };

  const handleToggle = async (value: boolean) => {
    setEnabled(value);
    await saveProfile({ toxicModeEnabled: value });
    
    if (value) {
      triggerToxicMessage('motivational');
    }
  };

  const triggerToxicMessage = (type: 'skippedTask' | 'brokenStreak' | 'ignoredReminder' | 'motivational') => {
    const message = getRandomToxicMessage(type);
    setCurrentMessage(message);
    setShowMessage(true);
    
    // Vibrate if available
    if ('vibrate' in navigator) {
      navigator.vibrate([100, 50, 100, 50, 200]);
    }
    
    // Auto-hide after 5 seconds
    setTimeout(() => setShowMessage(false), 5000);
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <div className="h-20 bg-secondary animate-pulse rounded-lg" />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6 animate-fade-in">
      {/* Toxic message overlay */}
      {showMessage && (
        <div className="fixed inset-0 bg-toxic/95 z-50 flex items-center justify-center p-6 animate-shake">
          <div className="text-center">
            <Skull className="w-20 h-20 text-toxic-foreground mx-auto mb-6 animate-pulse" />
            <p className="text-2xl font-bold text-toxic-foreground leading-relaxed">
              {currentMessage}
            </p>
            <button
              onClick={() => setShowMessage(false)}
              className="mt-8 text-toxic-foreground/70 text-sm underline"
            >
              I understand
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-4">
        <div className={cn(
          "w-14 h-14 rounded-xl flex items-center justify-center transition-all",
          enabled ? "bg-toxic glow-toxic animate-pulse" : "bg-secondary"
        )}>
          <Skull className={cn(
            "w-7 h-7",
            enabled ? "text-toxic-foreground" : "text-muted-foreground"
          )} />
        </div>
        <div className="flex-1">
          <h2 className="text-xl font-bold">TOXIC MODE</h2>
          <p className="text-sm text-muted-foreground">No excuses. No mercy.</p>
        </div>
      </div>

      {/* Toggle */}
      <div className="flex items-center justify-between p-4 bg-card border border-border rounded-lg">
        <Label htmlFor="toxic-mode" className="flex items-center gap-3 cursor-pointer">
          <AlertTriangle className={cn(
            "w-5 h-5",
            enabled ? "text-toxic" : "text-muted-foreground"
          )} />
          <div>
            <div className="font-medium">Enable Toxic Motivation</div>
            <div className="text-xs text-muted-foreground">
              Get harsh reminders when you slack off
            </div>
          </div>
        </Label>
        <Switch
          id="toxic-mode"
          checked={enabled}
          onCheckedChange={handleToggle}
        />
      </div>

      {/* Warning card */}
      {enabled && (
        <div className="p-4 bg-toxic/10 border border-toxic/30 rounded-lg space-y-3">
          <div className="flex items-center gap-2 text-toxic">
            <AlertTriangle className="w-5 h-5" />
            <span className="font-bold">ACTIVE</span>
          </div>
          <p className="text-sm text-muted-foreground">
            Toxic mode will trigger when you:
          </p>
          <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
            <li>Skip a scheduled task</li>
            <li>Ignore a reminder</li>
            <li>Break a routine streak</li>
          </ul>
        </div>
      )}

      {/* Broken streaks warning */}
      {brokenStreaks.length > 0 && enabled && (
        <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-lg animate-shake">
          <div className="flex items-center gap-2 text-destructive mb-2">
            <Flame className="w-5 h-5" />
            <span className="font-bold">BROKEN STREAKS</span>
          </div>
          <p className="text-sm text-muted-foreground">
            You broke your streak for: {brokenStreaks.join(', ')}
          </p>
          <p className="text-xs text-destructive mt-2">
            All that progress. Gone. Time to rebuild.
          </p>
        </div>
      )}

      {/* Demo buttons */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground uppercase tracking-wider">Test Messages</p>
        <div className="grid grid-cols-2 gap-2">
          {(['skippedTask', 'brokenStreak', 'ignoredReminder', 'motivational'] as const).map(type => (
            <button
              key={type}
              onClick={() => triggerToxicMessage(type)}
              disabled={!enabled}
              className={cn(
                "p-2 text-xs rounded-lg border transition-all",
                enabled 
                  ? "border-toxic/30 hover:bg-toxic/10 text-toxic" 
                  : "border-border text-muted-foreground cursor-not-allowed"
              )}
            >
              {type.replace(/([A-Z])/g, ' $1').trim()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
