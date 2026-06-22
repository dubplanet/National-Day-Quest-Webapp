import { collection, addDoc, query, where, getDocs, deleteDoc, doc, serverTimestamp, updateDoc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Holiday } from '../types';

export interface Reminder {
  id: string;
  userId: string;
  holidayId: string;
  holidayName: string;
  date: string; // YYYY-MM-DD
  remindDaysBefore: number;
  type: 'email' | 'in-app' | 'push';
  status: 'active' | 'sent';
  createdAt: any;
}

function getLocalGuestUser() {
  if (typeof window === 'undefined') return null;
  // If the user is formally authenticated with Firebase, ignore the local guest token
  if (auth.currentUser && !auth.currentUser.isAnonymous) return null;
  const saved = localStorage.getItem('local_guest_user');
  return saved ? JSON.parse(saved) : null;
}

export async function setReminder(holiday: Holiday, daysBefore: number, type: 'email' | 'in-app' | 'push') {
  const guest = getLocalGuestUser();
  if (guest) {
    const localReminders = JSON.parse(localStorage.getItem('local_reminders') || '[]');
    
    // Check if an active reminder for the same holiday, date and type already exists
    const existing = localReminders.find((r: any) => 
      r.userId === guest.uid && 
      r.holidayName === holiday.name && 
      r.date === holiday.date && 
      r.type === type &&
      r.status === 'active'
    );
    if (existing) {
      return existing.id;
    }

    const reminderId = 'rem_' + Math.random().toString(36).substring(2, 11);
    const reminderData = {
      id: reminderId,
      userId: guest.uid,
      holidayId: holiday.id,
      holidayName: holiday.name,
      date: holiday.date,
      remindDaysBefore: daysBefore,
      type,
      status: 'active',
      createdAt: new Date(),
    };
    localReminders.push(reminderData);
    localStorage.setItem('local_reminders', JSON.stringify(localReminders));
    window.dispatchEvent(new Event('local_reminders_updated'));
    return reminderId;
  }

  if (!auth.currentUser) throw new Error('Must be logged in');

  // Check if an active reminder for the same holiday, date and type already exists in Firestore
  const q = query(
    collection(db, 'reminders'),
    where('userId', '==', auth.currentUser.uid),
    where('holidayName', '==', holiday.name),
    where('date', '==', holiday.date),
    where('type', '==', type),
    where('status', '==', 'active')
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    return snap.docs[0].id;
  }

  const reminderData = {
    userId: auth.currentUser.uid,
    holidayId: holiday.id,
    holidayName: holiday.name,
    date: holiday.date,
    remindDaysBefore: daysBefore,
    type,
    status: 'active',
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, 'reminders'), reminderData);
  return docRef.id;
}

export async function getUserReminders() {
  const guest = getLocalGuestUser();
  if (guest) {
    const localReminders = JSON.parse(localStorage.getItem('local_reminders') || '[]');
    return localReminders.filter((r: any) => r.userId === guest.uid && r.status === 'active');
  }

  if (!auth.currentUser) return [];

  const q = query(
    collection(db, 'reminders'),
    where('userId', '==', auth.currentUser.uid),
    where('status', '==', 'active')
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reminder));
}

export function subscribeToUserReminders(callback: (reminders: Reminder[]) => void) {
  const guest = getLocalGuestUser();
  if (guest) {
    const loadReminders = () => {
      const localReminders = JSON.parse(localStorage.getItem('local_reminders') || '[]');
      const filtered = localReminders.filter((r: any) => r.userId === guest.uid && r.status === 'active');
      callback(filtered);
    };
    loadReminders();
    window.addEventListener('local_reminders_updated', loadReminders);
    return () => {
      window.removeEventListener('local_reminders_updated', loadReminders);
    };
  }

  if (!auth.currentUser) return () => {};

  const q = query(
    collection(db, 'reminders'),
    where('userId', '==', auth.currentUser.uid),
    where('status', '==', 'active')
  );

  return onSnapshot(q, (snapshot) => {
    const reminders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reminder));
    callback(reminders);
  });
}

export async function deleteReminder(id: string) {
  const guest = getLocalGuestUser();
  if (guest) {
    let localReminders = JSON.parse(localStorage.getItem('local_reminders') || '[]');
    localReminders = localReminders.filter((r: any) => r.id !== id);
    localStorage.setItem('local_reminders', JSON.stringify(localReminders));
    window.dispatchEvent(new Event('local_reminders_updated'));
    return;
  }

  await deleteDoc(doc(db, 'reminders', id));
}

export async function checkTodayReminders() {
  const reminders = await getUserReminders();
  const today = new Date();
  today.setHours(0,0,0,0);

  return reminders.filter(r => {
    const [y, m, d] = r.date.split('-').map(Number);
    const eventDate = new Date(y, m - 1, d);
    eventDate.setHours(0,0,0,0);
    
    const reminderDate = new Date(eventDate);
    reminderDate.setDate(eventDate.getDate() - r.remindDaysBefore);
    reminderDate.setHours(0,0,0,0);

    return today.getTime() === reminderDate.getTime();
  });
}

export async function markAsSent(id: string) {
  const guest = getLocalGuestUser();
  if (guest) {
    const localReminders = JSON.parse(localStorage.getItem('local_reminders') || '[]');
    const index = localReminders.findIndex((r: any) => r.id === id);
    if (index !== -1) {
      localReminders[index].status = 'sent';
      localStorage.setItem('local_reminders', JSON.stringify(localReminders));
      window.dispatchEvent(new Event('local_reminders_updated'));
    }
    return;
  }

  await updateDoc(doc(db, 'reminders', id), { status: 'sent' });
}
