import { useState, useEffect, useRef } from 'react';
import { Send, Sparkles, Bot, User, RefreshCw } from 'lucide-react';
import { getSuggestions } from '@/lib/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  type: 'user' | 'bot';
  text: string;
  timestamp: Date;
}

export function ImFreeMode() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    // Initial greeting
    if (messages.length === 0) {
      addBotMessage("Hey! Feeling restless? Tell me what you're in the mood for, or just say 'suggest' and I'll tell you what to do.");
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const addBotMessage = (text: string) => {
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      type: 'bot',
      text,
      timestamp: new Date(),
    }]);
  };

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMessage = input.trim();
    setInput('');

    // Add user message
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      type: 'user',
      text: userMessage,
      timestamp: new Date(),
    }]);

    setLoading(true);

    // Simulate thinking delay
    await new Promise(resolve => setTimeout(resolve, 500));

    // Get suggestions based on context
    const suggestions = await getSuggestions();

    // Generate response based on input
    const lowerInput = userMessage.toLowerCase();
    let response = '';

    if (lowerInput.includes('suggest') || lowerInput.includes('bored') || lowerInput.includes('free') || lowerInput.includes('what should')) {
      if (suggestions.length > 0) {
        response = `Here's what you should do:\n\n${suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n\n')}\n\nNo excuses. Pick one and start NOW.`;
      } else {
        response = "You have no tasks or routines set up. That's your first problem. Go create some structure in your life!";
      }
    } else if (lowerInput.includes('tired') || lowerInput.includes('exhausted')) {
      response = "Tired is a state of mind. But if you're truly spent, rest is productive too. Take a 20-minute power nap, then get back to work. Set an alarm.";
    } else if (lowerInput.includes('unmotivated') || lowerInput.includes('lazy')) {
      response = "Motivation is for amateurs. Discipline is what separates winners from losers. Start with ONE small task. Just ONE. Movement creates momentum.";
    } else if (lowerInput.includes('stressed') || lowerInput.includes('overwhelmed')) {
      response = "When overwhelmed, zoom out. Write down everything on your mind. Then pick the ONE thing that would make tomorrow easier. Do that first.";
    } else if (lowerInput.includes('hello') || lowerInput.includes('hi') || lowerInput.includes('hey')) {
      response = "Hey. Let's not waste time on pleasantries. What do you need help with?";
    } else {
      // Default response with suggestions
      if (suggestions.length > 0) {
        response = `I hear you. Here's what I recommend based on your profile and pending tasks:\n\n${suggestions[0]}\n\nNeed more options? Just say 'suggest'.`;
      } else {
        response = "I need more context. Tell me what you're feeling or just ask for suggestions.";
      }
    }

    setLoading(false);
    addBotMessage(response);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const refreshSuggestions = async () => {
    setLoading(true);
    await new Promise(resolve => setTimeout(resolve, 300));
    const suggestions = await getSuggestions();
    
    if (suggestions.length > 0) {
      addBotMessage(`Fresh suggestions:\n\n${suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n\n')}\n\nStop thinking. Start doing.`);
    } else {
      addBotMessage("Nothing to suggest. Your task list is empty. That's either very good or very bad.");
    }
    setLoading(false);
  };

  return (
    <div className="flex flex-col h-full animate-fade-in">
      {/* Header */}
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h2 className="font-bold">I'M FREE</h2>
            <p className="text-xs text-muted-foreground">Productivity Assistant</p>
          </div>
        </div>
        <Button 
          variant="ghost" 
          size="icon"
          onClick={refreshSuggestions}
          disabled={loading}
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
        </Button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {messages.map(message => (
          <div
            key={message.id}
            className={cn(
              "flex gap-3 animate-slide-in-right",
              message.type === 'user' && "flex-row-reverse"
            )}
          >
            <div className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
              message.type === 'bot' ? "bg-primary" : "bg-secondary"
            )}>
              {message.type === 'bot' ? (
                <Bot className="w-4 h-4 text-primary-foreground" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </div>
            <div className={cn(
              "max-w-[80%] p-3 rounded-lg",
              message.type === 'bot' 
                ? "bg-card border border-border" 
                : "bg-primary text-primary-foreground"
            )}>
              <p className="text-sm whitespace-pre-wrap">{message.text}</p>
            </div>
          </div>
        ))}
        
        {loading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Bot className="w-4 h-4 text-primary-foreground" />
            </div>
            <div className="bg-card border border-border p-3 rounded-lg">
              <div className="flex gap-1">
                <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-border">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Ask for suggestions..."
            disabled={loading}
          />
          <Button onClick={handleSend} disabled={!input.trim() || loading}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex gap-2 mt-2">
          {['Suggest something', "I'm bored", 'I feel lazy'].map(quick => (
            <button
              key={quick}
              onClick={() => setInput(quick)}
              className="text-xs px-2 py-1 bg-secondary rounded-md hover:bg-secondary/80 transition-colors"
            >
              {quick}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
