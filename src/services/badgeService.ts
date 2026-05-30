import { UserProfile } from '../types';

export interface Badge {
  id: string;
  name: string;
  category: 'shares' | 'streaks' | 'allies' | 'reminders' | 'special';
  level?: number;
  isUnlocked: boolean;
  icon: string;
  description?: string;
}

const BADGE_CONFIG = {
  shares: [
    { level: 10, name: 'Town Crier', icon: '📢' },
    { level: 20, name: 'Social Spark', icon: '✨' },
    { level: 30, name: 'Digital Diplomat', icon: '🌐' },
    { level: 40, name: 'Cultural Weaver', icon: '🕸️' },
    { level: 50, name: 'Social Architect', icon: '🏗️' },
  ],
  streaks: [
    { level: 10, name: 'Week One Warrior', icon: '⚔️' },
    { level: 20, name: 'Habit Former', icon: '🧱' },
    { level: 30, name: 'Unstoppable', icon: '🚄' },
    { level: 40, name: 'Legendary Run', icon: '🏆' },
    { level: 50, name: 'The Eternal', icon: '♾️' },
  ],
  allies: [
    { level: 10, name: 'Friendly Neighbor', icon: '🏘️' },
    { level: 20, name: 'Squad Leader', icon: '🎖️' },
    { level: 30, name: 'Alliance Architect', icon: '🏛️' },
    { level: 40, name: 'Global Diplomat', icon: '🗺️' },
    { level: 50, name: 'Universal Ally', icon: '🌌' },
  ],
  reminders: [
    { level: 10, name: 'The Punctual', icon: '⏱️' },
    { level: 20, name: 'Reliable Scout', icon: '⛺' },
    { level: 30, name: 'Master of Timing', icon: '⏳' },
    { level: 40, name: 'Chronos Guard', icon: '🛡️' },
    { level: 50, name: 'The Omniscient', icon: '👁️' },
  ],
};

export function checkAchievements(stats: UserProfile['stats']): Badge[] {
  const s = stats || { shares: 0, streak: 0, alliances: 0, reminders: 0 };
  
  const allBadges: Badge[] = [];

  // Shares
  BADGE_CONFIG.shares.forEach(b => {
    allBadges.push({
      id: `share-${b.level}`,
      name: b.name,
      category: 'shares',
      level: b.level,
      isUnlocked: (s.shares || 0) >= b.level,
      icon: b.icon
    });
  });

  // Streaks
  BADGE_CONFIG.streaks.forEach(b => {
    allBadges.push({
      id: `streak-${b.level}`,
      name: b.name,
      category: 'streaks',
      level: b.level,
      isUnlocked: (s.streak || 0) >= b.level,
      icon: b.icon
    });
  });

  // Allies
  BADGE_CONFIG.allies.forEach(b => {
    allBadges.push({
      id: `ally-${b.level}`,
      name: b.name,
      category: 'allies',
      level: b.level,
      isUnlocked: (s.alliances || 0) >= b.level,
      icon: b.icon
    });
  });

  // Reminders
  BADGE_CONFIG.reminders.forEach(b => {
    allBadges.push({
      id: `reminder-${b.level}`,
      name: b.name,
      category: 'reminders',
      level: b.level,
      isUnlocked: (s.reminders || 0) >= b.level,
      icon: b.icon
    });
  });

  // Special Event Badges
  const isBurgerMeisterUnlocked = typeof window !== 'undefined' ? localStorage.getItem('unlocked_badge_burger_meister') === 'true' : false;
  allBadges.push({
    id: 'special-burger-meister',
    name: 'Burger Meister',
    category: 'special',
    isUnlocked: isBurgerMeisterUnlocked,
    icon: '🍔',
    description: 'Claimed the Hamburger Day code.'
  });

  return allBadges;
}
