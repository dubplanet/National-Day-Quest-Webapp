import { doc, updateDoc, increment, getDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile } from '../types';
import { isToday } from 'date-fns';

export const XP_REWARDS = {
  ALLIANCE: 50,
  SHARE: 25,
  CONSISTENCY: 10,
  PREPAREDNESS: 10,
};

export function calculateLevel(xp: number): number {
  return Math.max(1, Math.floor(xp / 1000) + 1);
}

export function getXPForLevel(level: number): number {
  return (level - 1) * 1000;
}

export function getProfileTitle(level: number): string {
  if (level >= 50) return 'MASTER';
  if (level >= 25) return 'ELITE';
  if (level >= 10) return 'VETERAN';
  if (level >= 5) return 'SCOUT';
  return 'ROOKIE';
}

export function isBoosterActive(xpBoostExpiresAt?: string | null): boolean {
  if (!xpBoostExpiresAt) return false;
  return new Date(xpBoostExpiresAt) > new Date();
}

export async function addXP(userId: string, amount: number, statToIncrement?: keyof NonNullable<UserProfile['stats']>) {
  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const currentXP = data.xp || 0;
      const isBoost = isBoosterActive(data.xpBoostExpiresAt);
      const xpToAdd = isBoost ? amount * 2 : amount;
      const newXP = currentXP + xpToAdd;
      const newLevel = calculateLevel(newXP);
      
      const newProfile = {
        ...data,
        xp: newXP,
        level: newLevel,
        updatedAt: new Date() as any
      };
      
      if (statToIncrement) {
        if (!newProfile.stats) {
          newProfile.stats = { streak: 1, alliances: 0, shares: 0, reminders: 0 };
        }
        newProfile.stats[statToIncrement] = ((newProfile.stats[statToIncrement] || 0) as number) + 1;
      }
      
      localStorage.setItem(key, JSON.stringify(newProfile));
      window.dispatchEvent(new Event('local_profile_updated'));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount: xpToAdd } }));
      }
      return { xp: newXP, level: newLevel };
    }
    return { xp: amount, level: 1 };
  }

  const userRef = doc(db, 'users', userId);
  const userSnap = await getDoc(userRef);
  
  if (userSnap.exists()) {
    const data = userSnap.data();
    const currentXP = data.xp || 0;
    const isBoost = isBoosterActive(data.xpBoostExpiresAt);
    const xpToAdd = isBoost ? amount * 2 : amount;
    const newXP = currentXP + xpToAdd;
    const newLevel = calculateLevel(newXP);
    
    const updatePayload: any = {
      xp: increment(xpToAdd),
      level: newLevel,
      updatedAt: serverTimestamp()
    };

    if (statToIncrement) {
      updatePayload[`stats.${String(statToIncrement)}`] = increment(1);
    }
    
    await updateDoc(userRef, updatePayload);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount: xpToAdd } }));
    }
    
    return { xp: newXP, level: newLevel };
  }
}

export async function claimHolidayReward(
  userId: string, 
  holidayId: string, 
  holidayDate: string,
  actionType: 'alliance' | 'share_x' | 'share_facebook'
) {
  // Temporal Lock Check
  const [y, m, d] = holidayDate.split('-').map(Number);
  const date = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (!isToday(date)) {
    return { alreadyClaimed: false, status: 'NOT_ACTIVE' };
  }

  const amount = actionType === 'alliance' ? XP_REWARDS.ALLIANCE : XP_REWARDS.SHARE;
  const logId = `${userId}_${holidayId}_${actionType}`;

  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const logKey = `local_activity_log_${logId}`;
    
    if (localStorage.getItem(logKey)) {
      return { alreadyClaimed: true };
    }
    
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const isBoost = isBoosterActive(data.xpBoostExpiresAt);
      const xpToAdd = isBoost ? amount * 2 : amount;
      const currentXP = (data.xp || 0) + xpToAdd;
      const newLevel = calculateLevel(currentXP);
      
      const newProfile = {
        ...data,
        xp: currentXP,
        level: newLevel,
        updatedAt: new Date() as any
      };
      
      if (!newProfile.stats) {
        newProfile.stats = { streak: 1, alliances: 0, shares: 0, reminders: 0 };
      }
      
      if (actionType === 'alliance') {
        newProfile.stats.alliances = (newProfile.stats.alliances || 0) + 1;
      } else if (actionType.startsWith('share')) {
        newProfile.stats.shares = (newProfile.stats.shares || 0) + 1;
      }
      
      localStorage.setItem(key, JSON.stringify(newProfile));
      localStorage.setItem(logKey, JSON.stringify({
        userId,
        holidayId,
        actionType,
        xpAwarded: xpToAdd,
        createdAt: new Date()
      }));
      
      window.dispatchEvent(new Event('local_profile_updated'));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount: xpToAdd } }));
      }
      return { xp: currentXP, level: newLevel, alreadyClaimed: false };
    }
    return { alreadyClaimed: false };
  }

  const logRef = doc(db, 'activity_log', logId);
  const userRef = doc(db, 'users', userId);

  try {
    const result = await runTransaction(db, async (transaction) => {
      const logSnap = await transaction.get(logRef);
      if (logSnap.exists()) {
        return { alreadyClaimed: true };
      }

      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) throw new Error("User not found");

      const userData = userSnap.data();
      const isBoost = isBoosterActive(userData.xpBoostExpiresAt);
      const xpToAdd = isBoost ? amount * 2 : amount;
      const currentXP = (userData.xp || 0) + xpToAdd;
      const newLevel = calculateLevel(currentXP);
      
      const updatePayload: any = {
        xp: increment(xpToAdd),
        level: newLevel,
        updatedAt: serverTimestamp()
      };

      if (actionType === 'alliance') {
        updatePayload['stats.alliances'] = increment(1);
      } else if (actionType.startsWith('share')) {
        updatePayload['stats.shares'] = increment(1);
      }

      transaction.set(logRef, {
        userId,
        holidayId,
        actionType,
        xpAwarded: xpToAdd,
        createdAt: serverTimestamp()
      });

      transaction.update(userRef, updatePayload);

      return { xp: currentXP, level: newLevel, alreadyClaimed: false, xpAwarded: xpToAdd };
    });

    if (result && !result.alreadyClaimed && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount } }));
    }
    return result;
  } catch (error) {
    console.error("Reward transaction failed:", error);
    throw error;
  }
}

export async function checkRewardStatus(userId: string, holidayId: string) {
  const allianceId = `${userId}_${holidayId}_alliance`;
  const shareXId = `${userId}_${holidayId}_share_x`;
  const shareFbId = `${userId}_${holidayId}_share_facebook`;
  
  if (userId.startsWith('guest_')) {
    const allianceKey = `local_activity_log_${allianceId}`;
    const shareXKey = `local_activity_log_${shareXId}`;
    const shareFbKey = `local_activity_log_${shareFbId}`;
    
    return {
      allianceClaimed: localStorage.getItem(allianceKey) !== null,
      shareXClaimed: localStorage.getItem(shareXKey) !== null,
      shareFbClaimed: localStorage.getItem(shareFbKey) !== null
    };
  }

  const results = {
    allianceClaimed: false,
    shareXClaimed: false,
    shareFbClaimed: false
  };

  try {
    const allianceSnap = await getDoc(doc(db, 'activity_log', allianceId)).catch(e => {
       console.warn("Alliance check failed:", e);
       return null;
    });
    const shareXSnap = await getDoc(doc(db, 'activity_log', shareXId)).catch(e => {
       console.warn("Share X check failed:", e);
       return null;
    });
    const shareFbSnap = await getDoc(doc(db, 'activity_log', shareFbId)).catch(e => {
       console.warn("Share FB check failed:", e);
       return null;
    });

    if (allianceSnap?.exists()) results.allianceClaimed = true;
    if (shareXSnap?.exists()) results.shareXClaimed = true;
    if (shareFbSnap?.exists()) results.shareFbClaimed = true;

    return results;
  } catch (error) {
    console.error("Critical checkRewardStatus error:", error);
    return results;
  }
}

export async function submitDailyTrivia(
  userId: string,
  dateStr: string,
  isCorrect: boolean
) {
  const amount = 10 + (isCorrect ? 20 : 0);
  const logId = `${userId}_trivia_${dateStr}`;

  if (userId.startsWith('guest_')) {
    const key = `local_guest_profile_${userId}`;
    const logKey = `local_activity_log_${logId}`;
    
    if (localStorage.getItem(logKey)) {
      return { alreadyClaimed: true };
    }
    
    const saved = localStorage.getItem(key);
    if (saved) {
      const data = JSON.parse(saved) as UserProfile;
      const isBoost = isBoosterActive(data.xpBoostExpiresAt);
      const xpToAdd = isBoost ? amount * 2 : amount;
      const currentXP = (data.xp || 0) + xpToAdd;
      const newLevel = calculateLevel(currentXP);
      
      const newProfile = {
        ...data,
        xp: currentXP,
        level: newLevel,
        updatedAt: new Date() as any
      };
      
      if (!newProfile.stats) {
        newProfile.stats = { streak: 1, alliances: 0, shares: 0, reminders: 0 };
      }
      
      newProfile.stats.triviaAnswers = ((newProfile.stats as any).triviaAnswers || 0) + 1;
      if (isCorrect) {
        newProfile.stats.triviaCorrect = ((newProfile.stats as any).triviaCorrect || 0) + 1;
      }
      
      localStorage.setItem(key, JSON.stringify(newProfile));
      localStorage.setItem(logKey, JSON.stringify({
        userId,
        date: dateStr,
        actionType: 'trivia',
        isCorrect,
        xpAwarded: xpToAdd,
        createdAt: new Date()
      }));
      
      window.dispatchEvent(new Event('local_profile_updated'));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount: xpToAdd } }));
      }
      return { xp: currentXP, level: newLevel, xpAwarded: xpToAdd, alreadyClaimed: false };
    }
    return { alreadyClaimed: false };
  }

  const logRef = doc(db, 'activity_log', logId);
  const userRef = doc(db, 'users', userId);

  try {
    const result = await runTransaction(db, async (transaction) => {
      const logSnap = await transaction.get(logRef);
      if (logSnap.exists()) {
        return { alreadyClaimed: true };
      }

      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) throw new Error("User not found");

      const userData = userSnap.data();
      const isBoost = isBoosterActive(userData.xpBoostExpiresAt);
      const xpToAdd = isBoost ? amount * 2 : amount;
      const currentXP = (userData.xp || 0) + xpToAdd;
      const newLevel = calculateLevel(currentXP);

      const updatePayload: any = {
        xp: increment(xpToAdd),
        level: newLevel,
        updatedAt: serverTimestamp(),
        'stats.triviaAnswers': increment(1)
      };

      if (isCorrect) {
        updatePayload['stats.triviaCorrect'] = increment(1);
      }

      transaction.set(logRef, {
        userId,
        date: dateStr,
        actionType: 'trivia',
        isCorrect,
        xpAwarded: xpToAdd,
        createdAt: serverTimestamp()
      });

      transaction.update(userRef, updatePayload);

      return { xp: currentXP, level: newLevel, xpAwarded: xpToAdd, alreadyClaimed: false };
    });

    if (result && !result.alreadyClaimed && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount } }));
    }
    return result;
  } catch (error) {
    console.error("Trivia submission transaction failed:", error);
    throw error;
  }
}

export async function checkTriviaStatus(userId: string, dateStr: string) {
  const logId = `${userId}_trivia_${dateStr}`;
  
  if (userId.startsWith('guest_')) {
    const logKey = `local_activity_log_${logId}`;
    const savedLog = localStorage.getItem(logKey);
    if (savedLog) {
      const data = JSON.parse(savedLog);
      return {
        answered: true,
        isCorrect: data.isCorrect || false,
        xpAwarded: data.xpAwarded || 10
      };
    }
    return { answered: false, isCorrect: false, xpAwarded: 0 };
  }

  try {
    const logSnap = await getDoc(doc(db, 'activity_log', logId));
    if (logSnap.exists()) {
      const data = logSnap.data();
      return {
        answered: true,
        isCorrect: data.isCorrect || false,
        xpAwarded: data.xpAwarded || 10
      };
    }
    return { answered: false, isCorrect: false, xpAwarded: 0 };
  } catch (error) {
    console.error("checkTriviaStatus error:", error);
    return { answered: false, isCorrect: false, xpAwarded: 0 };
  }
}

