import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';

export interface TriviaQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  holidayName: string;
  date: string;
  isFallback?: boolean;
}

function getLocalTriviaFallback(dateStr: string, holidayName: string): TriviaQuestion {
  // Deterministically scramble options based on date string so it remains identical for all users
  const options = [
    holidayName,
    "National Sleep Outside Under the Stars Day",
    "International Virtual Air Guitar Championship Day"
  ];
  
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) {
    seed += dateStr.charCodeAt(i);
  }
  const correctIndex = seed % 3;
  
  // Swap correct answer to correctIndex
  const temp = options[0];
  options[0] = options[correctIndex];
  options[correctIndex] = temp;

  return {
    question: `Which of these rare and exciting celebrations is officially recognized on the registry for today (${dateStr})?`,
    options,
    correctIndex,
    holidayName,
    date: dateStr,
    isFallback: true
  };
}

export async function getDailyTrivia(dateStr: string): Promise<TriviaQuestion> {
  // 1. Resolve active holidays for this date to determine the theme
  const [year, month, day] = dateStr.split('-');
  const mdKey = `${month}-${day}`;
  const dayHolidays: string[] = [];

  // Add fixed date holidays
  if (nationalRegistry[mdKey]) {
    dayHolidays.push(...nationalRegistry[mdKey]);
  }

  // Add floating holidays
  const currentYear = parseInt(year, 10);
  if (floatingHolidays[currentYear]) {
    const floating = floatingHolidays[currentYear].filter(h => {
      const hMonth = String(h.month + 1).padStart(2, '0');
      const hDay = String(h.dayOfMonth).padStart(2, '0');
      return `${hMonth}-${hDay}` === mdKey;
    });
    dayHolidays.push(...floating.map(f => f.name));
  }

  // Default holiday name if none exists (fallback case)
  const holidayName = dayHolidays.length > 0 ? dayHolidays[0] : "National Day Quest";

  // 2. Query Firestore Caching layer to see if trivia exists
  const cacheRef = doc(db, 'daily_trivia', dateStr);
  try {
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      return cachedSnap.data() as TriviaQuestion;
    }
  } catch (error) {
    console.warn("daily_trivia Firestore cache read error:", error);
  }

  // 3. Return robust local fallback immediately if not cached in Firestore
  console.log(`Cache miss for daily trivia on ${dateStr}. Serving local fallback.`);
  return getLocalTriviaFallback(dateStr, holidayName);
}
