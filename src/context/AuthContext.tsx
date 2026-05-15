import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, updateDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { UserProfile } from '../types';
import { format, subDays } from 'date-fns';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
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

              try {
                await updateDoc(profileRef, {
                  lastLoginDate: today,
                  'stats.streak': newStreak,
                  updatedAt: serverTimestamp()
                });
              } catch (err) {
                console.error("Profile update error:", err);
                setProfile(existingProfile);
              }
            } else {
              setProfile(existingProfile);
            }
            setLoading(false);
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
            };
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
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAdmin: profile?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
};
