import { collection, query, where, getDocs, setDoc, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Holiday } from '../types';
import { fetchHolidaysForMonth } from './geminiService';
import { format } from 'date-fns';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';

export async function getHolidays(month: number, year: number, forceRefresh = false): Promise<Holiday[]> {
  const monthStr = (month + 1).toString().padStart(2, '0');
  const yearStr = year.toString();
  const cacheId = `calendar-${yearStr}-${monthStr}`;

  // 1. Prepare Local Registry (Immediate load)
  const localHolidays: Holiday[] = [];
  
  // Add Fixed Registry Holidays
  Object.entries(nationalRegistry).forEach(([mmDd, names]) => {
    if (mmDd.startsWith(monthStr)) {
      const dateStr = `${yearStr}-${mmDd}`;
      names.forEach(name => {
        localHolidays.push({
          id: `local-${yearStr}-${dateStr}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: name,
          date: dateStr,
          description: `${name} is observed on this day.`,
          categories: ['National Day'],
          type: 'national'
        });
      });
    }
  });

  // Add Floating Holidays
  const floatingForYear = floatingHolidays[year] || [];
  floatingForYear.forEach(h => {
    if (h.month === month) {
      const dateStr = `${yearStr}-${(h.month + 1).toString().padStart(2, '0')}-${h.dayOfMonth.toString().padStart(2, '0')}`;
      localHolidays.push({
        id: `local-${yearStr}-${dateStr}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: h.name,
        date: dateStr,
        description: `${h.name} is a holiday observed in ${yearStr}.`,
        categories: ['Holiday'],
        type: 'national'
      });
    }
  });

  // 2. Try Shared Global Cache (Pre-fetched AI Holidays)
  if (!forceRefresh) {
    try {
      const cacheRef = doc(db, 'holiday_calendars', cacheId);
      const cachedSnap = await getDoc(cacheRef);
      if (cachedSnap.exists()) {
        const data = cachedSnap.data();
        let aiHolidays = (data.holidays || []) as Holiday[];
        
        // Safety ID generation for old cached data
        aiHolidays = aiHolidays.map(h => ({
          ...h,
          id: h.id || `cache-${h.date}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
        }));
        
        // Merge AI holidays with local ones, preferring local for duplicates by name+date
        const merged = [...localHolidays];
        aiHolidays.forEach(aiH => {
          if (!merged.some(m => m.name.toLowerCase() === aiH.name.toLowerCase() && m.date === aiH.date)) {
            merged.push(aiH);
          }
        });
        return merged;
      }
    } catch (err) {
      console.warn("Shared cache read error:", err);
    }
  }

  // 3. Trigger AI Enrichment (Background fetch)
  // This will populate the cache for the NEXT load/other users
  fetchHolidaysForMonth(month, year).catch(err => console.error("AI Enrichment Error:", err));

  return localHolidays;
}
