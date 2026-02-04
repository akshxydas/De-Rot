import { useState } from 'react';
import { ArrowRight, ArrowLeft, Zap, Moon, Sun, Sparkles } from 'lucide-react';
import { saveProfile, UserProfile } from '@/lib/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface ProfileSetupProps {
  onComplete: () => void;
}

const HABITS = ['Exercise', 'Reading', 'Meditation', 'Journaling', 'Cooking', 'Learning', 'Music', 'Art'];
const INTERESTS = ['Technology', 'Sports', 'Science', 'Business', 'Health', 'Travel', 'Food', 'Gaming'];
const HOBBIES = ['Photography', 'Writing', 'Coding', 'Gardening', 'Crafts', 'Music', 'Dancing', 'Hiking'];

export function ProfileSetup({ onComplete }: ProfileSetupProps) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [habits, setHabits] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [hobbies, setHobbies] = useState<string[]>([]);
  const [passion, setPassion] = useState('');
  const [energyPreference, setEnergyPreference] = useState<'morning' | 'night' | 'flexible'>('flexible');

  const toggleItem = (item: string, list: string[], setList: (items: string[]) => void) => {
    setList(list.includes(item) ? list.filter(i => i !== item) : [...list, item]);
  };

  const handleComplete = async () => {
    await saveProfile({
      name: name || undefined,
      age: age ? parseInt(age) : undefined,
      gender: gender || undefined,
      habits,
      interests,
      hobbies,
      passion: passion || undefined,
      energyPreference,
      setupComplete: true,
    });
    onComplete();
  };

  const canProceed = () => {
    switch (step) {
      case 0: return true; // Name is optional
      case 1: return true; // Habits optional
      case 2: return true; // Interests optional
      case 3: return true; // Hobbies optional
      case 4: return true; // Energy preference has default
      default: return true;
    }
  };

  const steps = [
    // Step 0: Welcome & Name
    <div key="welcome" className="space-y-8 animate-fade-in">
      <div className="text-center">
        <div className="w-20 h-20 rounded-2xl bg-primary mx-auto mb-6 flex items-center justify-center glow-streak">
          <Zap className="w-10 h-10 text-primary-foreground" />
        </div>
        <h1 className="text-3xl font-bold mb-3">DISCIPLINE OS</h1>
        <p className="text-muted-foreground">
          Your personal productivity command center.
          <br />No excuses. No compromises.
        </p>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">What should we call you?</Label>
          <Input
            id="name"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Your name (optional)"
            className="text-center text-lg"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="age">Age</Label>
            <Input
              id="age"
              type="number"
              value={age}
              onChange={e => setAge(e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gender">Gender</Label>
            <Input
              id="gender"
              value={gender}
              onChange={e => setGender(e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>
      </div>
    </div>,

    // Step 1: Habits
    <div key="habits" className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Your Habits</h2>
        <p className="text-muted-foreground text-sm">What habits are you building?</p>
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        {HABITS.map(habit => (
          <button
            key={habit}
            onClick={() => toggleItem(habit, habits, setHabits)}
            className={cn(
              "px-4 py-2 rounded-full border transition-all",
              habits.includes(habit)
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border hover:border-muted-foreground"
            )}
          >
            {habit}
          </button>
        ))}
      </div>
    </div>,

    // Step 2: Interests
    <div key="interests" className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Your Interests</h2>
        <p className="text-muted-foreground text-sm">What topics fascinate you?</p>
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        {INTERESTS.map(interest => (
          <button
            key={interest}
            onClick={() => toggleItem(interest, interests, setInterests)}
            className={cn(
              "px-4 py-2 rounded-full border transition-all",
              interests.includes(interest)
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border hover:border-muted-foreground"
            )}
          >
            {interest}
          </button>
        ))}
      </div>
    </div>,

    // Step 3: Hobbies & Passion
    <div key="hobbies" className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Hobbies & Passion</h2>
        <p className="text-muted-foreground text-sm">What brings you joy?</p>
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        {HOBBIES.map(hobby => (
          <button
            key={hobby}
            onClick={() => toggleItem(hobby, hobbies, setHobbies)}
            className={cn(
              "px-4 py-2 rounded-full border transition-all",
              hobbies.includes(hobby)
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border hover:border-muted-foreground"
            )}
          >
            {hobby}
          </button>
        ))}
      </div>

      <div className="space-y-2 pt-4">
        <Label htmlFor="passion">Your biggest passion?</Label>
        <Input
          id="passion"
          value={passion}
          onChange={e => setPassion(e.target.value)}
          placeholder="What drives you? (optional)"
        />
      </div>
    </div>,

    // Step 4: Energy Preference
    <div key="energy" className="space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Peak Energy</h2>
        <p className="text-muted-foreground text-sm">When are you most productive?</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { value: 'morning', icon: Sun, label: 'Morning', desc: 'Early bird' },
          { value: 'night', icon: Moon, label: 'Night', desc: 'Night owl' },
          { value: 'flexible', icon: Sparkles, label: 'Flexible', desc: 'Anytime' },
        ].map(option => (
          <button
            key={option.value}
            onClick={() => setEnergyPreference(option.value as any)}
            className={cn(
              "p-4 rounded-xl border transition-all flex flex-col items-center gap-2",
              energyPreference === option.value
                ? "bg-primary border-primary glow-streak"
                : "border-border hover:border-muted-foreground"
            )}
          >
            <option.icon className={cn(
              "w-8 h-8",
              energyPreference === option.value ? "text-primary-foreground" : "text-muted-foreground"
            )} />
            <div className={cn(
              "font-medium",
              energyPreference === option.value ? "text-primary-foreground" : ""
            )}>
              {option.label}
            </div>
            <div className={cn(
              "text-xs",
              energyPreference === option.value ? "text-primary-foreground/70" : "text-muted-foreground"
            )}>
              {option.desc}
            </div>
          </button>
        ))}
      </div>
    </div>,
  ];

  const isLastStep = step === steps.length - 1;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Progress */}
      <div className="p-4">
        <div className="flex gap-1">
          {steps.map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-1 flex-1 rounded-full transition-all",
                i <= step ? "bg-primary" : "bg-secondary"
              )}
            />
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          {steps[step]}
        </div>
      </div>

      {/* Navigation */}
      <div className="p-4 flex gap-3">
        {step > 0 && (
          <Button
            variant="secondary"
            onClick={() => setStep(s => s - 1)}
            className="flex-1"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
        )}
        <Button
          onClick={isLastStep ? handleComplete : () => setStep(s => s + 1)}
          disabled={!canProceed()}
          className="flex-1"
        >
          {isLastStep ? (
            <>
              Start Grinding
              <Zap className="w-4 h-4 ml-2" />
            </>
          ) : (
            <>
              Continue
              <ArrowRight className="w-4 h-4 ml-2" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
