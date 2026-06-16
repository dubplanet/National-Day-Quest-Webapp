export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'user' | 'admin';
  hobbies?: string[];
  originCity?: string;
  birthday?: string; // YYYY-MM-DD
  xp: number;
  level: number;
  lastCelebratedLevel?: number;
  bonusPoints?: number;
  birthdayBonusClaimed?: boolean;
  stats?: {
    streak: number;
    alliances: number;
    shares: number;
    reminders: number;
    triviaAnswers?: number;
    triviaCorrect?: number;
  };
  location?: {
    city: string;
    lat: number;
    lng: number;
  };
  lastLoginDate?: string;
  badges: string[];
  credits: number;
  personalEvents?: PersonalEvent[];
  createdAt: any;
  updatedAt: any;
  coins?: number;
  activeAvatar?: string;
  unlockedAvatars?: string[];
  activeTheme?: string;
  unlockedThemes?: string[];
  xpBoostExpiresAt?: string | null;
  brokenStreakCount?: number | null;
  bannerGenerationsCount?: number;
}

export interface PersonalEvent {
  id: string;
  name: string;
  type: 'birthday' | 'anniversary' | 'mothers-day' | 'custom';
  date: string; // YYYY-MM-DD
  isRecurring: boolean;
}

export interface Holiday {
  id: string; // e.g. "2026-05-04-star-wars-day"
  name: string;
  date: string; // YYYY-MM-DD
  description: string;
  category?: string;
  categories: string[];
  emoji?: string;
  themeGradient?: string;
  isFoodDeal?: boolean;
  isRetailDeal?: boolean;
  isFreeEvent?: boolean;
  isKidFriendly?: boolean;
  isPersonal?: boolean;
  type?: string;
  deals?: {
    store: string;
    offer: string;
    code?: string;
    type: 'online' | 'in-store' | 'app-only';
    link?: string;
  }[];
  history?: string;
  fact?: string;
  customImageUrl?: string;
  customStoragePath?: string;
  customImagePosition?: string;
  tempYPosition?: number;
  isDeleted?: boolean;
}

export interface Post {
  id: string;
  userId: string;
  userDisplayName?: string;
  userPhotoURL?: string;
  holidayId: string;
  holidayName?: string;
  imageUrl: string;
  caption: string;
  likes: number;
  createdAt: any;
  status: 'published' | 'flagged';
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}
