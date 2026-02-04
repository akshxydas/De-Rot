import { useState, useEffect } from 'react';
import { User, Edit2, Trash2, Database, Shield, Info, Bell, Volume2 } from 'lucide-react';
import { getProfile, saveProfile, UserProfile } from '@/lib/storage';
import { testAlarm, initNotifications } from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CustomSoundSettings } from './CustomSoundSettings';

interface SettingsProps {
  onResetProfile: () => void;
}

export function Settings({ onResetProfile }: SettingsProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [passion, setPassion] = useState('');

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    const p = await getProfile();
    setProfile(p);
    if (p) {
      setName(p.name || '');
      setAge(p.age?.toString() || '');
      setPassion(p.passion || '');
    }
  };

  const handleSave = async () => {
    await saveProfile({
      name: name || undefined,
      age: age ? parseInt(age) : undefined,
      passion: passion || undefined,
    });
    await loadProfile();
    setEditing(false);
  };

  const handleClearData = async () => {
    if (confirm('This will delete ALL your data. Are you absolutely sure?')) {
      // Clear IndexedDB
      const databases = await indexedDB.databases();
      for (const db of databases) {
        if (db.name) {
          indexedDB.deleteDatabase(db.name);
        }
      }
      onResetProfile();
    }
  };

  return (
    <div className="p-4 space-y-6 animate-fade-in">
      {/* Profile Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <User className="w-5 h-5" />
            Profile
          </h2>
          {!editing && (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              <Edit2 className="w-4 h-4 mr-2" />
              Edit
            </Button>
          )}
        </div>

        <div className="bg-card border border-border rounded-lg p-4 space-y-4">
          {editing ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="age">Age</Label>
                <Input
                  id="age"
                  type="number"
                  value={age}
                  onChange={e => setAge(e.target.value)}
                  placeholder="Your age"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="passion">Passion</Label>
                <Input
                  id="passion"
                  value={passion}
                  onChange={e => setPassion(e.target.value)}
                  placeholder="What drives you?"
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleSave} className="flex-1">Save</Button>
                <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Name</span>
                <span className="font-medium">{profile?.name || 'Not set'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Age</span>
                <span className="font-medium">{profile?.age || 'Not set'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Energy</span>
                <span className="font-medium capitalize">{profile?.energyPreference || 'Flexible'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Passion</span>
                <span className="font-medium">{profile?.passion || 'Not set'}</span>
              </div>
              {profile?.habits && profile.habits.length > 0 && (
                <div>
                  <span className="text-muted-foreground text-sm">Habits</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {profile.habits.map(h => (
                      <span key={h} className="text-xs bg-secondary px-2 py-1 rounded-full">
                        {h}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Notifications Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Bell className="w-5 h-5" />
          Notifications
        </h2>

        <div className="bg-card border border-border rounded-lg p-4 space-y-4">
          <p className="text-sm text-muted-foreground">
            Reminders will play an alarm sound when your tasks or routines are due.
            Make sure notifications are enabled in your browser.
          </p>
          
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => testAlarm('task')}
              className="flex-1"
            >
              <Volume2 className="w-4 h-4 mr-2" />
              Test Task Alarm
            </Button>
            <Button
              variant="secondary"
              onClick={() => testAlarm('routine')}
              className="flex-1"
            >
              <Volume2 className="w-4 h-4 mr-2" />
              Test Routine Alarm
            </Button>
          </div>

          <Button
            variant="outline"
            onClick={() => initNotifications()}
            className="w-full"
          >
            <Bell className="w-4 h-4 mr-2" />
            Enable Browser Notifications
          </Button>

          <div className="border-t border-border pt-4 mt-4">
            <CustomSoundSettings />
          </div>
        </div>
      </div>

      {/* Data Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Database className="w-5 h-5" />
          Data
        </h2>

        <div className="bg-card border border-border rounded-lg p-4 space-y-4">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-primary" />
            <div>
              <div className="font-medium">100% Offline</div>
              <div className="text-xs text-muted-foreground">
                All data stored locally on your device
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <Button
              variant="destructive"
              onClick={handleClearData}
              className="w-full"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear All Data
            </Button>
            <p className="text-xs text-muted-foreground text-center mt-2">
              This will delete all tasks, routines, and settings
            </p>
          </div>
        </div>
      </div>

      {/* About Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Info className="w-5 h-5" />
          About
        </h2>

        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-center">
            <div className="text-2xl font-bold text-primary mb-1">DISCIPLINE OS</div>
            <div className="text-sm text-muted-foreground mb-4">v1.0.0</div>
            <p className="text-xs text-muted-foreground">
              Your personal offline productivity command center.
              <br />
              No excuses. No compromises. No cloud.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
