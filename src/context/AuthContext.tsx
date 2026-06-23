import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, updateDoc, onSnapshot, increment } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { UserProfile } from '../types';
import { format, subDays } from 'date-fns';
import { calculateLevel, XP_REWARDS } from '../services/xpService';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  signInAsLocalGuest: () => any;
  refreshProfile: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
  signInAsLocalGuest: () => null,
  refreshProfile: () => {},
  logout: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [localGuestActive, setLocalGuestActive] = useState(false);

  const refreshProfile = () => {
    const savedGuestUser = localStorage.getItem('local_guest_user');
    if (savedGuestUser) {
      const parsedUser = JSON.parse(savedGuestUser);
      const savedGuestProfile = localStorage.getItem(`local_guest_profile_${parsedUser.uid}`);
      if (savedGuestProfile) {
        setProfile(JSON.parse(savedGuestProfile));
      }
    }
  };

  const signInAsLocalGuest = () => {
    const guestUid = 'guest_' + Math.random().toString(36).substring(2, 11);
    const guestUserObj = {
      uid: guestUid,
      displayName: 'Guest Celebrator',
      isAnonymous: true,
      email: '',
      photoURL: ''
    };
    
    // Save to localStorage
    localStorage.setItem('local_guest_user', JSON.stringify(guestUserObj));
    
    // Set states
    setUser(guestUserObj as any);
    
    // Create guest profile
    const today = format(new Date(), 'yyyy-MM-dd');
    const guestProfile: UserProfile = {
      uid: guestUid,
      displayName: 'Guest Celebrator',
      email: '',
      photoURL: '',
      role: 'user',
      lastLoginDate: today,
      badges: [],
      credits: 5,
      xp: 0,
      level: 1,
      stats: {
        streak: 1,
        alliances: 0,
        shares: 0,
        reminders: 0
      },
      createdAt: new Date() as any,
      updatedAt: new Date() as any,
      coins: 100,
      activeAvatar: 'explorer_scout',
      unlockedAvatars: ['explorer_scout', 'celebration_seeker', 'holiday_chef'],
      activeTheme: 'default',
      unlockedThemes: ['default'],
      xpBoostExpiresAt: null,
      lastCelebratedLevel: 1,
    };
    
    localStorage.setItem(`local_guest_profile_${guestUid}`, JSON.stringify(guestProfile));
    setProfile(guestProfile);
    setLocalGuestActive(true);
    return guestUserObj;
  };

  const logout = async () => {
    try {
      if (user?.uid && user.uid.startsWith('guest_')) {
        localStorage.removeItem(`local_guest_profile_${user.uid}`);
      }
      localStorage.removeItem('local_guest_user');
    } catch (err) {
      console.error('Error clearing local guest storage:', err);
    }

    // Set states to null immediately to log out the UI instantly
    setUser(null);
    setProfile(null);
    setLocalGuestActive(false);

    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out of Firebase:', error);
    }
  };

  useEffect(() => {
    const handleProfileUpdate = () => {
      const savedGuestUser = localStorage.getItem('local_guest_user');
      if (savedGuestUser) {
        const parsedUser = JSON.parse(savedGuestUser);
        const savedGuestProfile = localStorage.getItem(`local_guest_profile_${parsedUser.uid}`);
        if (savedGuestProfile) {
          setProfile(JSON.parse(savedGuestProfile));
        }
      }
    };
    window.addEventListener('local_profile_updated', handleProfileUpdate);

    // Check if there is a local guest user saved
    const savedGuestUser = localStorage.getItem('local_guest_user');
    if (savedGuestUser) {
      const parsedUser = JSON.parse(savedGuestUser);
      setUser(parsedUser);
      const savedGuestProfile = localStorage.getItem(`local_guest_profile_${parsedUser.uid}`);
      if (savedGuestProfile) {
        const existingProfile = JSON.parse(savedGuestProfile) as UserProfile;
        const today = format(new Date(), 'yyyy-MM-dd');
        
        if (existingProfile.lastLoginDate !== today) {
          const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
          let newStreak = existingProfile.stats?.streak || 0;
          
          if (existingProfile.lastLoginDate === yesterday) {
            newStreak += 1;
          } else {
            newStreak = 1;
          }
          
          existingProfile.lastLoginDate = today;
          if (!existingProfile.stats) {
            existingProfile.stats = { streak: 1, alliances: 0, shares: 0, reminders: 0 };
          }
          existingProfile.stats.streak = newStreak;
          
          // Award daily consistency XP!
          existingProfile.xp = (existingProfile.xp || 0) + XP_REWARDS.CONSISTENCY;
          existingProfile.level = calculateLevel(existingProfile.xp);
          existingProfile.updatedAt = new Date() as any;
          
          localStorage.setItem(`local_guest_profile_${parsedUser.uid}`, JSON.stringify(existingProfile));
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount: XP_REWARDS.CONSISTENCY } }));
          }
        }
        
        setProfile(existingProfile);
      }
      setLoading(false);
      return () => {
        window.removeEventListener('local_profile_updated', handleProfileUpdate);
      };
    }

    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      const savedGuestCheck = localStorage.getItem('local_guest_user');
      if (!user && savedGuestCheck) {
        // Clear local guest if Firebase claims signed out
        localStorage.removeItem('local_guest_user');
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      if (savedGuestCheck) {
        return;
      }

      setUser(user);
      
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (user) {
        // Fetch or create profile
        const profileRef = doc(db, 'users', user.uid);
        
        // Use a real-time listener for the profile
        unsubscribeProfile = onSnapshot(profileRef, async (profileSnap) => {
          if (profileSnap.exists()) {
            const existingProfile = profileSnap.data() as UserProfile;
            const today = format(new Date(), 'yyyy-MM-dd');
            
            // Just update last login date and streak if needed
            if (existingProfile.lastLoginDate !== today) {
              const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
              let newStreak = existingProfile.stats?.streak || 0;
              
              if (existingProfile.lastLoginDate === yesterday) {
                newStreak += 1;
              } else {
                newStreak = 1;
              }

              const newLevel = calculateLevel((existingProfile.xp || 0) + XP_REWARDS.CONSISTENCY);
              const updatedProfile: UserProfile = {
                ...existingProfile,
                lastLoginDate: today,
                stats: {
                  ...(existingProfile.stats || { streak: 1, alliances: 0, shares: 0, reminders: 0 }),
                  streak: newStreak
                },
                xp: (existingProfile.xp || 0) + XP_REWARDS.CONSISTENCY,
                level: newLevel
              };

              // Optimistically update profile state to avoid flashing level 1
              setProfile(updatedProfile);
              setLoading(false);

              try {
                const updates: any = {
                  lastLoginDate: today,
                  'stats.streak': newStreak,
                  xp: increment(XP_REWARDS.CONSISTENCY),
                  level: newLevel,
                  updatedAt: serverTimestamp()
                };
                await updateDoc(profileRef, updates);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('xp_rewarded', { detail: { amount: XP_REWARDS.CONSISTENCY } }));
                }
              } catch (err) {
                console.error("Profile update error:", err);
                setProfile(existingProfile);
              }
            } else {
              setProfile(existingProfile);
              setLoading(false);
            }
          } else {
            // Create profile if it doesn't exist
            const today = format(new Date(), 'yyyy-MM-dd');
            const newProfile: UserProfile = {
              uid: user.uid,
              displayName: user.displayName || 'Celebrator',
              email: user.email || '',
              photoURL: user.photoURL || '',
              role: 'user',
              lastLoginDate: today,
              badges: [],
              credits: 5,
              xp: 0,
              level: 1,
              stats: {
                streak: 0,
                alliances: 0,
                shares: 0,
                reminders: 0
              },
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              coins: 100,
              activeAvatar: 'explorer_scout',
              unlockedAvatars: ['explorer_scout', 'celebration_seeker', 'holiday_chef'],
              activeTheme: 'default',
              unlockedThemes: ['default'],
              xpBoostExpiresAt: null,
              lastCelebratedLevel: 1,
            };

            // Set the new profile state immediately so the UI doesn't see null/loading state
            setProfile(newProfile);
            setLoading(false);

            try {
              await setDoc(profileRef, newProfile);
            } catch (err) {
              console.error("Profile create error:", err);
            }
          }
        }, (err) => {
          console.error("Profile snapshot error:", err);
          setLoading(false);
        });
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
      window.removeEventListener('local_profile_updated', handleProfileUpdate);
    };
  }, [localGuestActive]);

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAdmin: profile?.role === 'admin' || user?.email?.toLowerCase() === 'hparsonsmoney@gmail.com', signInAsLocalGuest, refreshProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
