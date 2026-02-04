import { useState, useRef, useEffect } from 'react';
import { Music, Upload, Trash2, Play, CheckCircle } from 'lucide-react';
import { getCustomSounds, saveCustomSound, removeCustomSound, CustomSounds, playAlarmSound } from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export function CustomSoundSettings() {
  const [customSounds, setCustomSounds] = useState<CustomSounds>({});
  const [uploading, setUploading] = useState<'task' | 'routine' | null>(null);
  const taskInputRef = useRef<HTMLInputElement>(null);
  const routineInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCustomSounds(getCustomSounds());
  }, []);

  const handleFileSelect = async (type: 'task' | 'routine', file: File) => {
    if (!file) return;
    
    // Validate file type
    if (!file.type.startsWith('audio/')) {
      alert('Please select an audio file (MP3, WAV, etc.)');
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      alert('File is too large. Please select an audio file under 2MB.');
      return;
    }

    setUploading(type);

    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        const audioData = e.target?.result as string;
        saveCustomSound(type, audioData);
        setCustomSounds(prev => ({ ...prev, [type]: audioData }));
        setUploading(null);
      };
      reader.onerror = () => {
        alert('Failed to read audio file');
        setUploading(null);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Error processing audio file:', error);
      setUploading(null);
    }
  };

  const handleRemoveSound = (type: 'task' | 'routine') => {
    removeCustomSound(type);
    setCustomSounds(prev => {
      const updated = { ...prev };
      delete updated[type];
      return updated;
    });
  };

  const handleTestSound = (type: 'task' | 'routine') => {
    playAlarmSound(type);
  };

  return (
    <div className="space-y-4">
      <h3 className="font-medium flex items-center gap-2">
        <Music className="w-4 h-4" />
        Custom Alarm Sounds
      </h3>

      {/* Task Sound */}
      <div className="bg-secondary/50 rounded-lg p-3 space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-sm">Task Alarm</Label>
          {customSounds.task ? (
            <span className="text-xs text-primary flex items-center gap-1">
              <CheckCircle className="w-3 h-3" />
              Custom sound set
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Default sound</span>
          )}
        </div>
        
        <div className="flex gap-2">
          <input
            ref={taskInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect('task', file);
            }}
          />
          
          <Button
            variant="secondary"
            size="sm"
            onClick={() => taskInputRef.current?.click()}
            disabled={uploading === 'task'}
            className="flex-1"
          >
            <Upload className="w-3 h-3 mr-1" />
            {uploading === 'task' ? 'Uploading...' : 'Upload'}
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleTestSound('task')}
          >
            <Play className="w-3 h-3" />
          </Button>
          
          {customSounds.task && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleRemoveSound('task')}
              className="text-destructive"
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          )}
        </div>
      </div>

      {/* Routine Sound */}
      <div className="bg-secondary/50 rounded-lg p-3 space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-sm">Routine Alarm</Label>
          {customSounds.routine ? (
            <span className="text-xs text-primary flex items-center gap-1">
              <CheckCircle className="w-3 h-3" />
              Custom sound set
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Default sound</span>
          )}
        </div>
        
        <div className="flex gap-2">
          <input
            ref={routineInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect('routine', file);
            }}
          />
          
          <Button
            variant="secondary"
            size="sm"
            onClick={() => routineInputRef.current?.click()}
            disabled={uploading === 'routine'}
            className="flex-1"
          >
            <Upload className="w-3 h-3 mr-1" />
            {uploading === 'routine' ? 'Uploading...' : 'Upload'}
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleTestSound('routine')}
          >
            <Play className="w-3 h-3" />
          </Button>
          
          {customSounds.routine && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleRemoveSound('routine')}
              className="text-destructive"
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Upload MP3 or WAV files under 2MB. Custom sounds will play instead of the default alarm.
      </p>
    </div>
  );
}
