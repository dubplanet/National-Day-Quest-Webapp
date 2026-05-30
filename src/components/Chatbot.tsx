import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MessageCircle, X, Send, Sparkles, Smile } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getOracleResponse } from '../services/geminiService';
import { getHolidays } from '../services/holidayService';
import { subscribeToUserReminders, Reminder } from '../services/reminderService';
import { Message } from '../types';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';

export const Chatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const { profile } = useAuth();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (profile?.uid) {
      const unsubscribe = subscribeToUserReminders((data) => {
        setReminders(data);
      });
      return () => unsubscribe();
    }
  }, [profile?.uid]);

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: "Hello, how can I help you today?",
          timestamp: Date.now(),
        },
      ]);
    }
  }, [messages.length]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (forcedInput?: string) => {
    const messageText = forcedInput || input;
    if (!messageText.trim()) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: messageText,
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const today = new Date();
      const month = today.getMonth();
      const year = today.getFullYear();
      const todayStr = format(today, 'yyyy-MM-dd');
      
      const allHolidays = await getHolidays(month, year);
      const todayHolidays = allHolidays.filter(h => h.date === todayStr);
      const todayHolidaysText = todayHolidays.map(h => h.name).join(', ') || "No specific national holidays detected.";

      const upcomingEvents = [
        ...(profile?.personalEvents || []),
        ...reminders
      ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
      
      // Map history to Gemini format, stripping the initial welcome message 
      // because Gemini API strictly requires history to start with a 'user' message.
      const history = messages
        .filter(m => m.id !== 'welcome')
        .map(m => ({
          role: m.role === 'user' ? 'user' : 'model' as 'user' | 'model',
          parts: [{ text: m.content }]
        }));
      
      const response = await getOracleResponse(
        messageText, 
        profile, 
        upcomingEvents, 
        todayHolidaysText,
        history
      );
      
      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response || "I'm sorry, Seeker. The archive stream is fluctuating. Please restate your query.",
        timestamp: Date.now(),
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (error) {
      console.error(error);
    } finally {
      setIsTyping(false);
    }
  };

  const quickActions = [
    { label: "Today's Quest", icon: Sparkles, query: "What are the quests for today?" },
    { label: "Surprise Me", icon: Smile, query: "Give me a random fun national day fact!" },
  ];

  return (
    <div className="fixed bottom-6 right-6 z-[60] flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="mb-4 w-[350px] sm:w-[400px] max-w-[calc(100vw-3rem)] h-[500px] bg-white rounded-3xl shadow-2xl flex flex-col border border-gray-100 overflow-hidden"
          >
            {/* Header */}
            <div 
              className="p-4 text-white flex justify-between items-center"
              style={{ background: 'linear-gradient(to right, var(--primary-theme), #4f46e5)' }}
            >
              <div className="flex items-center gap-3">
                <div className="bg-white/20 p-2 rounded-xl">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">QuestBot</h3>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
                    <span className="text-[10px] opacity-80">Online & Ready to Quest</span>
                  </div>
                </div>
              </div>
              <button 
                onClick={() => setIsOpen(false)} 
                className="hover:bg-white/10 p-1.5 rounded-lg transition-colors"
                aria-label="Close Chatbot"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-grow p-4 overflow-y-auto space-y-4 custom-scrollbar bg-gray-50/50">
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div 
                    className={`max-w-[85%] p-3 rounded-2xl text-sm ${
                      m.role === 'user' 
                        ? 'text-white rounded-tr-none' 
                        : 'bg-white text-gray-800 shadow-sm border border-gray-100 rounded-tl-none'
                    }`}
                    style={m.role === 'user' ? { backgroundColor: 'var(--primary-theme)' } : {}}
                  >
                    <div className="markdown-body prose prose-sm max-w-none prose-slate">
                      <ReactMarkdown 
                        components={{
                          a: ({node, href, ...props}) => {
                            const isInternal = href && href.startsWith('/');
                            if (isInternal) {
                              return <Link to={href} {...props} className="text-blue-500 underline hover:text-blue-700 break-all" onClick={() => setIsOpen(false)} />;
                            }
                            return <a href={href} {...props} className="text-blue-500 underline hover:text-blue-700 break-all" target="_blank" rel="noopener noreferrer" />;
                          },
                          ul: ({node, ...props}) => <ul {...props} className="list-disc pl-4 space-y-1" />,
                          ol: ({node, ...props}) => <ol {...props} className="list-decimal pl-4 space-y-1" />,
                          p: ({node, ...props}) => <p {...props} className="mb-2 last:mb-0" />
                        }}
                      >
                        {m.content}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-white px-4 py-3 rounded-2xl shadow-sm border border-gray-100 rounded-tl-none flex gap-1">
                    <div className="w-1.5 h-1.5 bg-indigo-300 rounded-full animate-bounce" />
                    <div className="w-1.5 h-1.5 bg-indigo-300 rounded-full animate-bounce [animation-delay:0.2s]" />
                    <div className="w-1.5 h-1.5 bg-indigo-300 rounded-full animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Actions */}
            {!isTyping && messages.length > 0 && (
              <div className="px-4 py-2 flex gap-2 overflow-x-auto no-scrollbar bg-gray-50/50">
                {quickActions.map((action, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(action.query)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 rounded-full text-[10px] font-black text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-all whitespace-nowrap shadow-sm"
                  >
                    <action.icon className="w-3 h-3" />
                    {action.label}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="p-4 bg-white border-t border-gray-100">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Suggestions for Star Wars Day?"
                  className="flex-grow bg-gray-50 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
                />
                <button
                  onClick={() => handleSend()}
                  disabled={!input.trim() || isTyping}
                  className="text-white p-2.5 rounded-xl transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--primary-theme)' }}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-gray-400 mt-2 text-center uppercase tracking-widest font-bold">Powered by Gemini AI</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 text-white rounded-2xl shadow-xl flex items-center justify-center transition-all ring-4 ring-indigo-50"
        style={{ backgroundColor: 'var(--primary-theme)' }}
        aria-label={isOpen ? "Close Chatbot" : "Open Chatbot"}
      >
        <MessageCircle className="w-7 h-7" />
      </motion.button>
    </div>
  );
};
