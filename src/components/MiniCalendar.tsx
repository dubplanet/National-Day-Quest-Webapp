import React, { useState } from 'react';
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, isToday, setMonth as setDateMonth, setYear as setDateYear } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, PartyPopper, Calendar as CalendarIcon, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Holiday } from '../types';
import { useAuth } from '../context/AuthContext';

interface MiniCalendarProps {
  onDayClick: (date: Date) => void;
  personalEvents: any[];
  selectedDate: Date | null;
}

interface CalendarDayProps {
  day: Date;
  onDayClick: (date: Date) => void;
  personal: any[];
  isSelectedMonth: boolean;
  isSelected: boolean | null;
  isTodayDate: boolean;
}

const CalendarDay: React.FC<CalendarDayProps> = ({ day, onDayClick, personal, isSelectedMonth, isSelected, isTodayDate }) => {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div 
      className="relative group/day"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      onClick={() => onDayClick(day)}
    >
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className={`
          aspect-square w-full flex flex-col items-center justify-center rounded-2xl text-xs font-black transition-all border-2 relative
          ${isSelected ? 'text-white border-rose-500 shadow-lg scale-105 z-10' : 'hover:bg-slate-50 border-transparent'}
          ${isTodayDate && !isSelected ? 'border-rose-400 text-slate-900 bg-rose-50/30' : ''}
          ${personal.length > 0 && !isSelected && !isTodayDate ? 'bg-rose-50 text-rose-900' : ''}
          ${!isSelectedMonth ? 'opacity-20 pointer-events-none' : ''}
        `}
        style={isSelected ? { backgroundColor: '#f43f5e' } : {}}
      >
        {personal.length > 0 && !isSelected && (
          <motion.div
            animate={{ 
              scale: [1, 1.1, 1],
              opacity: [0.1, 0.3, 0.1]
            }}
            transition={{ 
              duration: 2, 
              repeat: Infinity,
              ease: "easeInOut" 
            }}
            className="absolute inset-0 bg-rose-400 rounded-2xl pointer-events-none"
          />
        )}
        
        {format(day, 'd')}

        {personal.length > 0 && (
          <div 
            className={`absolute bottom-2 w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-rose-500'}`} 
          />
        )}
      </motion.button>

      {/* Tooltip on Hover/Tap */}
      <AnimatePresence>
        {showTooltip && personal.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className={`
              absolute bottom-full mb-3 w-56 bg-slate-900 text-white p-4 rounded-2xl text-[10px] pointer-events-none z-50 shadow-2xl
              ${day.getDay() <= 1 ? 'left-0' : day.getDay() >= 5 ? 'right-0' : 'left-1/2 -translate-x-1/2'}
            `}
          >
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-rose-400 mb-2 flex items-center gap-1.5">
              <PartyPopper className="w-3 h-3" />
              Celebrations
            </div>
            <div className="space-y-1.5 text-left">
              {personal.map((e) => (
                <div key={e.id} className="flex items-start gap-1.5 leading-tight">
                  <div className="w-1.5 h-1.5 rounded-full mt-1 shrink-0 bg-rose-500" />
                  <span className="font-bold text-[11px]">{e.name}</span>
                </div>
              ))}
            </div>
            <div className={`
              absolute top-full border-8 border-transparent border-t-slate-900
              ${day.getDay() <= 1 ? 'left-3' : day.getDay() >= 5 ? 'right-3' : 'left-1/2 -translate-x-1/2'}
            `} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const MiniCalendar: React.FC<MiniCalendarProps> = ({ onDayClick, personalEvents, selectedDate }) => {
  const [currentDate, setCurrentDate] = useState(new Date()); 

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

  const handleMonthChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setCurrentDate(setDateMonth(currentDate, parseInt(e.target.value)));
  };

  const handleYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setCurrentDate(setDateYear(currentDate, parseInt(e.target.value)));
  };

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const years = Array.from({ length: 11 }, (_, i) => 2020 + i);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const getEventsForDay = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const seenNames = new Set<string>();
    const personal = personalEvents.filter(e => {
        // Only show personal celebrations for the exact date matching current year/month/day
        if (e.date !== dateStr) return false;
        
        // De-duplicate by name on this specific date
        if (seenNames.has(e.name.toLowerCase())) return false;
        seenNames.add(e.name.toLowerCase());
        return true;
    });
    return { personal };
  };

  return (
    <div className="calendar-container-glow bg-white rounded-[2.5rem] shadow-2xl shadow-rose-900/5 border-2 border-slate-50 p-6 md:p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex gap-2">
          <select
            value={currentDate.getMonth()}
            onChange={handleMonthChange}
            className="bg-transparent font-black text-2xl md:text-3xl text-slate-900 border-none p-0 focus:ring-0 cursor-pointer hover:text-rose-600 transition-colors appearance-none"
          >
            {months.map((month, i) => (
              <option key={month} value={i}>{month}</option>
            ))}
          </select>
          <select
            value={currentDate.getFullYear()}
            onChange={handleYearChange}
            className="bg-transparent font-black text-2xl md:text-3xl text-slate-400 border-none p-0 focus:ring-0 cursor-pointer hover:text-rose-600 transition-colors appearance-none"
          >
            {years.map(year => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button onClick={prevMonth} className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center hover:bg-slate-100 transition-colors">
            <ChevronLeft className="w-5 h-5 text-slate-900" />
          </button>
          <button onClick={nextMonth} className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center hover:bg-slate-100 transition-colors">
            <ChevronRight className="w-5 h-5 text-slate-900" />
          </button>
        </div>
      </div>

      {/* Grid Header */}
      <div className="grid grid-cols-7 gap-2 mb-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => (
          <div key={`${day}-${i}`}>{day}</div>
        ))}
      </div>

      {/* Grid Days */}
      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => {
          const { personal } = getEventsForDay(day);
          const isSelectedMonth = isSameMonth(day, monthStart);
          const isSelected = selectedDate && isSameDay(day, selectedDate);
          const isTodayDate = isToday(day);

          return (
            <CalendarDay 
              key={day.toString()}
              day={day}
              onDayClick={onDayClick}
              personal={personal}
              isSelectedMonth={isSelectedMonth}
              isSelected={isSelected}
              isTodayDate={isTodayDate}
            />
          );
        })}
      </div>
    </div>
  );
};
