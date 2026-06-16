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
        const lower = name.toLowerCase();
        const isFood = lower.includes("donut") || lower.includes("doughnut") || lower.includes("hamburger") || lower.includes("macaroon") || lower.includes("pizza");
        localHolidays.push({
          id: `local-${dateStr}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: name,
          date: dateStr,
          description: `${name} is observed on this day.`,
          categories: ['National Day'],
          type: 'national',
          isFoodDeal: isFood,
          emoji: isFood ? (lower.includes("pizza") ? '🍕' : lower.includes("hamburger") ? '🍔' : lower.includes("donut") || lower.includes("doughnut") ? '🍩' : '🍪') : undefined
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
        id: `local-${dateStr}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: h.name,
        date: dateStr,
        description: `${h.name} is a holiday observed in ${yearStr}.`,
        categories: ['Holiday'],
        type: 'national'
      });
    }
  });

  // Fetch manual overrides for the active month
  let overrides: Holiday[] = [];
  try {
    const startStr = `${yearStr}-${monthStr}-01`;
    const endStr = `${yearStr}-${monthStr}-31`;
    const qOverrides = query(
      collection(db, 'holidays'),
      where('date', '>=', startStr),
      where('date', '<=', endStr)
    );
    const overridesSnap = await getDocs(qOverrides);
    overrides = overridesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Holiday));
  } catch (err) {
    console.error("Error fetching manual overrides:", err);
  }

  const applyOverrides = (list: Holiday[]) => {
    let result = [...list];
    overrides.forEach(ov => {
      const idx = result.findIndex(h => h.name.toLowerCase() === ov.name.toLowerCase() && h.date === ov.date);
      if (idx !== -1) {
        if (ov.isDeleted) {
          result.splice(idx, 1);
        } else {
          result[idx] = { ...result[idx], ...ov };
        }
      } else {
        if (!ov.isDeleted) {
          result.push(ov);
        }
      }
    });
    return result;
  };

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
        
        // Merge: Use localHolidays (supplied database) as the source of truth for dates/names, and merge AI-enriched fields.
        const merged = localHolidays.map(localH => {
          const aiH = aiHolidays.find(m => m.name.toLowerCase() === localH.name.toLowerCase());
          if (aiH) {
            return {
              ...localH,
              description: aiH.description || localH.description,
              categories: aiH.categories || localH.categories,
              emoji: aiH.emoji || localH.emoji,
              themeGradient: aiH.themeGradient || localH.themeGradient,
              deals: aiH.deals || localH.deals,
              isFoodDeal: aiH.isFoodDeal ?? localH.isFoodDeal,
              isRetailDeal: aiH.isRetailDeal ?? localH.isRetailDeal,
              isFreeEvent: aiH.isFreeEvent ?? localH.isFreeEvent,
              isKidFriendly: aiH.isKidFriendly ?? localH.isKidFriendly
            };
          }
          return localH;
        });
        return applyOverrides(merged);
      }
    } catch (err) {
      console.warn("Shared cache read error:", err);
    }
  }

  // 3. Trigger AI Enrichment (Background fetch)
  // This will populate the cache for the NEXT load/other users
  fetchHolidaysForMonth(month, year).catch(err => console.error("AI Enrichment Error:", err));

  return applyOverrides(localHolidays);
}
