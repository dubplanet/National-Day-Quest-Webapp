import confetti from 'canvas-confetti';

export function triggerConfetti(colors?: string[]) {
  const duration = 3 * 1000;
  const animationEnd = Date.now() + duration;
  const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0, colors };

  function randomInRange(min: number, max: number) {
    return Math.random() * (max - min) + min;
  }

  const interval: any = setInterval(function() {
    const timeLeft = animationEnd - Date.now();

    if (timeLeft <= 0) {
      return clearInterval(interval);
    }

    const particleCount = 50 * (timeLeft / duration);
    // since particles fall down, start a bit higher than random
    confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
    confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
  }, 250);
}

export function formatToMMDDYYYY(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const parts = dateStr.includes('T') ? dateStr.split('T')[0].split('-') : dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const [y, m, d] = parts;
    return `${m}/${d}/${y}`;
  } catch (e) {
    return dateStr;
  }
}

export function formatDateObjToMMDDYYYY(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${m}/${d}/${y}`;
}

export const categoryColors: Record<string, string> = {
  'Major': '#f43f5e', // rose-500
  'Food': '#f97316', // orange-500
  'Activity': '#3b82f6', // blue-500
  'Learning': '#8b5cf6', // violet-500
  'Social': '#ec4899', // pink-500
  'Humor': '#eab308', // yellow-500
  'National Day': '#6366f1', // indigo-500
  'Birthday': '#f43f5e', // rose-500
  'Celebration': '#10b981', // emerald-500
  'Default': '#6366f1' // indigo-500
};

export function getCategoryColor(category?: string) {
  if (!category) return categoryColors['Default'];
  return categoryColors[category] || categoryColors['Default'];
}

export const QUEST_COLORS = [
  '#6B21A8', // Royal Purple
  '#166534', // Forest Green
  '#C2410C', // Burnt Orange
  '#0F766E', // Slate Teal
  '#991B1B', // Crimson
  '#1E40AF', // Midnight Blue
  '#3730A3', // Indigo
  '#86198F', // Magenta
  '#111827', // Obsidian
  '#3F6212', // Olive
  '#FFB800', // Logo Gold (11th color)
  '#701A75'  // Plum
];

export function getDailyThemeColor() {
  const day = new Date().getDate();
  // Map day X to index X-1 to make day 11 color index 10
  return QUEST_COLORS[(day - 1) % QUEST_COLORS.length];
}

export function getLocalTimeRemaining() {
  const now = new Date();
  const nextMidnight = new Date();
  nextMidnight.setHours(24, 0, 0, 0); 
  
  const total = nextMidnight.getTime() - now.getTime();
  const seconds = Math.max(0, Math.floor((total / 1000) % 60));
  const minutes = Math.max(0, Math.floor((total / 1000 / 60) % 60));
  const hours = Math.max(0, Math.floor((total / (1000 * 60 * 60))));
  
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  
  // Transition check: if it's the very last second before midnight
  const isTransitioning = total < 1000 && total > 0;
  
  return {
    total,
    hours,
    minutes,
    seconds,
    hh,
    mm,
    ss,
    formatted: `${hh}:${mm}:${ss}`,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    isTransitioning
  };
}

export function getTimeRemaining(targetDateStr: string) {
  const now = new Date();
  
  // Set target to 12:00 AM of the target date
  // targetDateStr is expected in YYYY-MM-DD
  const [y, m, d] = targetDateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d, 0, 0, 0);
  
  const total = target.getTime() - now.getTime();
  const seconds = Math.max(0, Math.floor((total / 1000) % 60));
  const minutes = Math.max(0, Math.floor((total / 1000 / 60) % 60));
  const hours = Math.max(0, Math.floor((total / (1000 * 60 * 60))));
  
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  
  return {
    total,
    hours,
    minutes,
    seconds,
    hh,
    mm,
    ss,
    formatted: `${hh}:${mm}:${ss}`
  };
}

export function triggerFireworks() {
  const duration = 6 * 1000;
  const animationEnd = Date.now() + duration;

  const interval: any = setInterval(function() {
    const timeLeft = animationEnd - Date.now();

    if (timeLeft <= 0) {
      return clearInterval(interval);
    }

    confetti({
      particleCount: 60,
      spread: 120,
      startVelocity: 35,
      origin: { x: Math.random() * 0.8 + 0.1, y: Math.random() * 0.4 + 0.2 },
      colors: ['#EF4444', '#FFFFFF', '#3B82F6', '#F59E0B', '#EAB308']
    });
  }, 350);
}

