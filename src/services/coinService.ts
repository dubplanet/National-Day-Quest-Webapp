import { doc, getDoc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile } from '../types';

export interface AvatarDefinition {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  description: string;
  badgeStyle?: string;
}

export const AVATARS: AvatarDefinition[] = [
  { id: 'explorer_scout', name: 'Explorer Scout', emoji: '🧭', cost: 0, description: 'Default starter explorer scout.' },
  { id: 'celebration_seeker', name: 'Celebration Seeker', emoji: '✨', cost: 0, description: 'Friendly holiday enthusiast companion.' },
  { id: 'holiday_chef', name: 'Culinary Chef', emoji: '🍳', cost: 0, description: 'Perfect companion for food holidays.' },
  { id: 'midnight_wizard', name: 'Midnight Chrono-Wizard', emoji: '🧙‍♂️', cost: 100, description: 'Time-bender who loves midnight flips.', badgeStyle: 'animate-pulse text-indigo-400 drop-shadow-[0_0_8px_rgba(129,140,248,0.7)]' },
  { id: 'cybernetic_voyager', name: 'Cybernetic Voyager', emoji: '🚀', cost: 150, description: 'Glows dynamically inside active lobbies.', badgeStyle: 'text-cyan-400 font-bold border-cyan-500 drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]' },
  { id: 'carnival_king', name: 'Party Carnival King', emoji: '👑', cost: 200, description: 'Fires dynamic confetti sprays on profile hover.', badgeStyle: 'text-yellow-400 font-black drop-shadow-[0_0_12px_rgba(253,224,71,0.95)]' }
];

export interface ThemeDefinition {
  id: string;
  name: string;
  cost: number;
  description: string;
  primaryColor: string;
  bgClass: string;
  textClass: string;
  previewGradient: string;
}

export const THEMES: ThemeDefinition[] = [
  { id: 'default', name: 'Sunshine Gold', cost: 0, description: 'Standard holiday quest gold styling.', primaryColor: '#FFB800', bgClass: 'bg-[#f8fafc]', textClass: 'text-slate-800', previewGradient: 'from-amber-400 to-yellow-500' },
  { id: 'cyberpunk', name: 'Cyberpunk Neon', cost: 40, description: 'Neon pink accent on deep space dark background.', primaryColor: '#EC4899', bgClass: 'bg-[#0f0c1b]', textClass: 'text-purple-100', previewGradient: 'from-pink-500 to-purple-600' },
  { id: 'ocean', name: 'Deep Ocean', cost: 40, description: 'Dynamic cyan accent on subsea dark teal background.', primaryColor: '#06B6D4', bgClass: 'bg-[#041724]', textClass: 'text-cyan-100', previewGradient: 'from-cyan-400 to-blue-600' },
  { id: 'sunset', name: 'Retro Sunset', cost: 40, description: 'Warm orange accent on deep vintage dark red background.', primaryColor: '#F97316', bgClass: 'bg-[#1a0f0f]', textClass: 'text-orange-100', previewGradient: 'from-orange-500 to-rose-700' }
];

export function getCoins(profile: UserProfile | null): number {
  if (!profile) return 0;
  // Fallback to 100 free coins if coins is undefined
  return profile.coins !== undefined ? profile.coins : 100;
}

export function getUnlockedAvatars(profile: UserProfile | null): string[] {
  if (!profile) return ['explorer_scout'];
  const unlocked = profile.unlockedAvatars || [];
  // Ensure default three are always unlocked
  const starter = ['explorer_scout', 'celebration_seeker', 'holiday_chef'];
  const unique = Array.from(new Set([...starter, ...unlocked]));
  return unique;
}

export function getUnlockedThemes(profile: UserProfile | null): string[] {
  if (!profile) return ['default'];
  const unlocked = profile.unlockedThemes || [];
  if (!unlocked.includes('default')) {
    unlocked.unshift('default');
  }
  return unlocked;
}

// Purchase package configuration
export interface PurchasePackage {
  id: string;
  coins: number;
  price: string;
  title: string;
  description: string;
  popular?: boolean;
  bonusText?: string;
}

export const COIN_PACKAGES: PurchasePackage[] = [
  { id: 'pack_small', coins: 100, price: '$0.99', title: 'Handful of Coins', description: 'Perfect to recover a missed day or two.' },
  { id: 'pack_large', coins: 200, price: '$1.99', title: 'Treasure Chest', description: 'Includes standard double boosters & badges!', popular: true },
  { id: 'pack_bundle', coins: 600, price: '$4.99', title: 'Treasure Sack', description: 'Includes standard double boosters, custom badge & huge bonus!', bonusText: '100 Coin Bonus' }
];

// Helper to update coins & configuration of local storage or Firestore
export async function buyCoins(userId: string, coinsAmount: number): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const currentCoins = data.coins !== undefined ? data.coins : 100;
      data.coins = currentCoins + coinsAmount;
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      coins: increment(coinsAmount)
    });
    return true;
  } catch (err) {
    console.error('buyCoins error:', err);
    return false;
  }
}

// Purchase and unlock Avatar
export async function unlockAvatar(userId: string, avatarId: string, cost: number): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const currentCoins = data.coins !== undefined ? data.coins : 100;
      if (currentCoins < cost) return false;
      
      data.coins = currentCoins - cost;
      const unlocked = data.unlockedAvatars || [];
      if (!unlocked.includes(avatarId)) {
        unlocked.push(avatarId);
      }
      data.unlockedAvatars = unlocked;
      data.activeAvatar = avatarId; // Automatically equip on unlock
      
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) return false;
    const data = userSnap.data() as UserProfile;
    const currentCoins = data.coins !== undefined ? data.coins : 100;
    if (currentCoins < cost) return false;

    const unlocked = data.unlockedAvatars || [];
    if (!unlocked.includes(avatarId)) {
      unlocked.push(avatarId);
    }

    await updateDoc(userRef, {
      coins: currentCoins - cost,
      unlockedAvatars: unlocked,
      activeAvatar: avatarId
    });
    return true;
  } catch (err) {
    console.error('unlockAvatar error:', err);
    return false;
  }
}

// Equip Avatar
export async function equipAvatar(userId: string, avatarId: string): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      data.activeAvatar = avatarId;
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      activeAvatar: avatarId
    });
    return true;
  } catch (err) {
    console.error('equipAvatar error:', err);
    return false;
  }
}

// Purchase and unlock Theme
export async function unlockTheme(userId: string, themeId: string, cost: number): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const currentCoins = data.coins !== undefined ? data.coins : 100;
      if (currentCoins < cost) return false;
      
      data.coins = currentCoins - cost;
      const unlocked = data.unlockedThemes || [];
      if (!unlocked.includes(themeId)) {
        unlocked.push(themeId);
      }
      data.unlockedThemes = unlocked;
      data.activeTheme = themeId; // Automatically equip on unlock
      
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) return false;
    const data = userSnap.data() as UserProfile;
    const currentCoins = data.coins !== undefined ? data.coins : 100;
    if (currentCoins < cost) return false;

    const unlocked = data.unlockedThemes || [];
    if (!unlocked.includes(themeId)) {
      unlocked.push(themeId);
    }

    await updateDoc(userRef, {
      coins: currentCoins - cost,
      unlockedThemes: unlocked,
      activeTheme: themeId
    });
    return true;
  } catch (err) {
    console.error('unlockTheme error:', err);
    return false;
  }
}

// Equip Theme
export async function equipTheme(userId: string, themeId: string): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      data.activeTheme = themeId;
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      activeTheme: themeId
    });
    return true;
  } catch (err) {
    console.error('equipTheme error:', err);
    return false;
  }
}

// Purchase Double XP Booster
export async function buyXPBooster(userId: string, cost = 30): Promise<boolean> {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 24); // 24 hours
  const expiryStr = expiry.toISOString();

  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const currentCoins = data.coins !== undefined ? data.coins : 100;
      if (currentCoins < cost) return false;

      data.coins = currentCoins - cost;
      data.xpBoostExpiresAt = expiryStr;
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) return false;
    const data = userSnap.data() as UserProfile;
    const currentCoins = data.coins !== undefined ? data.coins : 100;
    if (currentCoins < cost) return false;

    await updateDoc(userRef, {
      coins: currentCoins - cost,
      xpBoostExpiresAt: expiryStr
    });
    return true;
  } catch (err) {
    console.error('buyXPBooster error:', err);
    return false;
  }
}

// Repair Streak
export async function repairStreak(userId: string, cost = 50, originalStreak: number): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const currentCoins = data.coins !== undefined ? data.coins : 100;
      if (currentCoins < cost) return false;

      data.coins = currentCoins - cost;
      if (!data.stats) {
        data.stats = { streak: 1, alliances: 0, shares: 0, reminders: 0 };
      }
      data.stats.streak = originalStreak; // Restore the streak count
      data.brokenStreakCount = null; // Clear the broken streak count
      
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) return false;
    const data = userSnap.data() as UserProfile;
    const currentCoins = data.coins !== undefined ? data.coins : 100;
    if (currentCoins < cost) return false;

    await updateDoc(userRef, {
      coins: currentCoins - cost,
      'stats.streak': originalStreak,
      brokenStreakCount: null // Clear the broken streak count
    });
    return true;
  } catch (err) {
    console.error('repairStreak error:', err);
    return false;
  }
}

// Dismiss Streak Rescue
export async function dismissStreakRescue(userId: string): Promise<boolean> {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      data.brokenStreakCount = null;
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event('local_profile_updated'));
      return true;
    }
    return false;
  }

  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      brokenStreakCount: null
    });
    return true;
  } catch (err) {
    console.error('dismissStreakRescue error:', err);
    return false;
  }
}
