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
  type: 'email' | 'in-app';
  status: 'active' | 'sent';
  createdAt: any;
}

export async function setReminder(holiday: Holiday, daysBefore: number, type: 'email' | 'in-app') {
  if (!auth.currentUser) throw new Error('Must be logged in');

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
  await updateDoc(doc(db, 'reminders', id), { status: 'sent' });
}
