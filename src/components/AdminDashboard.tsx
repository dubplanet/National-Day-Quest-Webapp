import React, { useState, useEffect, useRef, useCallback } from 'react';
import { collection, query, limit, onSnapshot, doc, updateDoc, deleteDoc, setDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { Post, UserProfile, Holiday } from '../types';
import { Shield, Trash2, CheckCircle, Flag, Users, Image as ImageIcon, Plus, Calendar as CalendarIcon, Save, X, Sparkles, Search, Upload, Move, Trash, Camera, Mail, Zap, RefreshCw, Tag, ExternalLink, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { format } from 'date-fns';
import { generateHolidayDetails } from '../services/deepseekService';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';
import holidayContent from '../data/holidayContent.json';

export const AdminDashboard: React.FC = () => {
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [manualHolidays, setManualHolidays] = useState<Holiday[]>([]);
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'content' | 'users' | 'holidays' | 'moderation' | 'messages' | 'deals'>('moderation');
  const [messages, setMessages] = useState<any[]>([]);

  // ── Deals Refresh State ──
  const [dealsDate, setDealsDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [dealsSyncStatus, setDealsSyncStatus] = useState<Record<string, 'idle' | 'loading' | 'success' | 'error'>>({});
  const [dealsSyncResult, setDealsSyncResult] = useState<Record<string, any[]>>({});
  const [dealsSyncError, setDealsSyncError] = useState<Record<string, string>>({});
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [dealsDateHolidays, setDealsDateHolidays] = useState<string[]>([]);

  // Holiday Override State
  const [showOverride, setShowOverride] = useState(false);
  const [newHoliday, setNewHoliday] = useState<Partial<Holiday>>({
    name: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    description: '',
    categories: ['General'],
    emoji: '🎉',
    themeGradient: 'steel',
    isFoodDeal: false,
    isRetailDeal: false,
    isFreeEvent: false,
    isKidFriendly: false,
    deals: []
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  // Form File Input Reference
  const formFileInputRef = useRef<HTMLInputElement>(null);

  // Search & Edit state
  const [searchVal, setSearchVal] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [isUploadingFormImage, setIsUploadingFormImage] = useState(false);

  // Custom Deal form fields
  const [customDealStore, setCustomDealStore] = useState('');
  const [customDealOffer, setCustomDealOffer] = useState('');
  const [customDealCode, setCustomDealCode] = useState('');
  const [customDealType, setCustomDealType] = useState<'online' | 'in-store' | 'app-only'>('online');
  const [customDealLink, setCustomDealLink] = useState('');

  useEffect(() => {
    if (!isAdmin) return;

    const qPosts = query(collection(db, 'posts'), limit(100));
    const unsubPosts = onSnapshot(qPosts, (snap) => {
      setAllPosts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Post)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'posts'));

    const qUsers = query(collection(db, 'users'), limit(100));
    const unsubUsers = onSnapshot(qUsers, (snap) => {
      setUsers(snap.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'users'));

    const qHolidays = query(collection(db, 'holidays'), limit(100));
    const unsubHolidays = onSnapshot(qHolidays, (snap) => {
      setManualHolidays(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Holiday)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'holidays'));

    const qMessages = query(collection(db, 'contact_messages'), limit(100));
    const unsubMessages = onSnapshot(qMessages, (snap) => {
      const msgs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      msgs.sort((a, b) => {
        const tA = a.createdAt?.seconds || 0;
        const tB = b.createdAt?.seconds || 0;
        return tB - tA;
      });
      setMessages(msgs);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'contact_messages'));

    return () => {
      unsubPosts();
      unsubUsers();
      unsubHolidays();
      unsubMessages();
    };
  }, [isAdmin]);

  const handleDeletePost = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post?')) return;
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user\'s profile? This action cannot be undone.')) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
    } catch (err) {
      console.error("Error deleting user profile:", err);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: 'user' | 'admin') => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
    } catch (err) {
      console.error(err);
    }
  };

  const handleStatusUpdate = async (postId: string, status: 'published' | 'flagged') => {
    try {
      await updateDoc(doc(db, 'posts', postId), { status });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteOverride = async (holidayId: string, name?: string, date?: string) => {
    if (!confirm('Are you sure you want to delete this event/holiday?')) return;
    try {
      const match = holidayId.match(/^(\d{4})-(\d{2}-\d{2})-(.+)$/);
      let isRegistryOrFloating = false;
      let slug = '';
      let extractedDate = '';
      if (match) {
        const year = parseInt(match[1], 10);
        const mmDd = match[2];
        extractedDate = `${match[1]}-${mmDd}`;
        slug = match[3];

        if (nationalRegistry[mmDd]) {
          isRegistryOrFloating = true;
        }

        const floatForYear = floatingHolidays[year] || [];
        if (floatForYear.some(fh => fh.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === slug)) {
          isRegistryOrFloating = true;
        }
      }

      if (isRegistryOrFloating) {
        const holidaySnap = await getDoc(doc(db, 'holidays', holidayId));
        const currentData = holidaySnap.exists() ? holidaySnap.data() : {};
        const holidayName = name || currentData.name || '';
        const holidayDate = date || extractedDate || currentData.date || '';

        await setDoc(doc(db, 'holidays', holidayId), {
          ...currentData,
          id: holidayId,
          name: holidayName,
          date: holidayDate,
          isDeleted: true,
          updatedAt: serverTimestamp()
        });
      } else {
        await deleteDoc(doc(db, 'holidays', holidayId));
      }

      if (match && !isRegistryOrFloating) {
        const dealCacheId = `deal-${slug}-${extractedDate}`;
        await deleteDoc(doc(db, 'holiday_deals', dealCacheId));
        await deleteDoc(doc(db, 'holiday_history', `history-${slug}`));
        await deleteDoc(doc(db, 'holiday_facts', `fact-${slug}`));
      }
    } catch (err) {
      console.error("Error deleting holiday override:", err);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!confirm('Are you sure you want to delete this message?')) return;
    try {
      await deleteDoc(doc(db, 'contact_messages', msgId));
    } catch (err) {
      console.error("Error deleting message:", err);
    }
  };

  const handleToggleMessageRead = async (msgId: string, currentStatus: string) => {
    try {
      await updateDoc(doc(db, 'contact_messages', msgId), {
        status: currentStatus === 'read' ? 'unread' : 'read'
      });
    } catch (err) {
      console.error("Error updating message status:", err);
    }
  };

  const handleAutofillDetails = async () => {
    if (!newHoliday.name || !newHoliday.date) {
      setGenerationError("Please enter both a Day Name and Date first.");
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);

    try {
      const details = await generateHolidayDetails(newHoliday.name, newHoliday.date);
      setNewHoliday(prev => ({
        ...prev,
        ...details
      }));
    } catch (err: any) {
      setGenerationError(err.message || "Failed to generate holiday details. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFormImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file.');
      return;
    }

    setIsUploadingFormImage(true);
    try {
      const slug = (newHoliday.name || 'holiday').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const storageRefPath = `holiday-images/${slug}-${Date.now()}.jpg`;
      const fileRef = ref(storage, storageRefPath);

      await uploadBytes(fileRef, file);
      const downloadUrl = await getDownloadURL(fileRef);

      // Clean up previous uploaded image in the same session if any
      if (newHoliday.customStoragePath && newHoliday.customStoragePath.startsWith('holiday-images/')) {
        try {
          const oldFileRef = ref(storage, newHoliday.customStoragePath);
          await deleteObject(oldFileRef);
        } catch (delErr) {
          console.warn("Failed to delete previous temp image:", delErr);
        }
      }

      setNewHoliday(prev => ({
        ...prev,
        customImageUrl: downloadUrl,
        customStoragePath: storageRefPath,
        customImagePosition: '50% 50%',
        tempYPosition: 50
      }));
    } catch (err: any) {
      console.error("Error uploading form image:", err);
      alert(`Upload failed: ${err.message}`);
    } finally {
      setIsUploadingFormImage(false);
      if (formFileInputRef.current) {
        formFileInputRef.current.value = '';
      }
    }
  };

  const handleFormImageRemove = async () => {
    if (!confirm('Are you sure you want to remove the custom cover photo?')) return;
    
    if (newHoliday.customStoragePath && newHoliday.customStoragePath.startsWith('holiday-images/')) {
      try {
        const fileRef = ref(storage, newHoliday.customStoragePath);
        await deleteObject(fileRef);
      } catch (err) {
        console.warn("Failed to delete custom image from Storage during removal:", err);
      }
    }

    setNewHoliday(prev => ({
      ...prev,
      customImageUrl: '',
      customStoragePath: '',
      customImagePosition: '50% 50%',
      tempYPosition: 50
    }));
  };

  const handleAddCustomDeal = () => {
    if (!customDealStore || !customDealOffer) {
      alert('Please fill in both the Store and Offer fields.');
      return;
    }

    const newDeal: any = {
      store: customDealStore,
      offer: customDealOffer,
      type: customDealType
    };
    
    if (customDealCode) {
      newDeal.code = customDealCode;
    }
    if (customDealLink) {
      newDeal.link = customDealLink;
    }

    setNewHoliday(prev => ({
      ...prev,
      deals: [...(prev.deals || []), newDeal]
    }));

    setCustomDealStore('');
    setCustomDealOffer('');
    setCustomDealCode('');
    setCustomDealType('online');
    setCustomDealLink('');
  };

  const handleAddNewClick = () => {
    setEditingId(null);
    setNewHoliday({
      name: '',
      date: format(new Date(), 'yyyy-MM-dd'),
      description: '',
      categories: ['General'],
      emoji: '🎉',
      themeGradient: 'steel',
      isFoodDeal: false,
      isRetailDeal: false,
      isFreeEvent: false,
      isKidFriendly: false,
      deals: [],
      history: '',
      fact: '',
      customImageUrl: '',
      customStoragePath: '',
      customImagePosition: '50% 50%',
      tempYPosition: 50
    });
    setShowOverride(true);
  };

  const handleEditHoliday = async (name: string, date: string) => {
    setSearchVal('');
    setIsLoadingDetails(true);
    setErrorDetails(null);
    setShowOverride(true);
    
    try {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const id = `${date}-${name.toLowerCase().replace(/\s+/g, '-')}`;
      
      let fetchedHoliday: Partial<Holiday> = {
        name,
        date,
        description: `${name} is observed on this day.`,
        categories: ['General'],
        emoji: '🎉',
        themeGradient: 'steel',
        isFoodDeal: false,
        isRetailDeal: false,
        isFreeEvent: false,
        isKidFriendly: false,
        deals: []
      };

      const holidaySnap = await getDoc(doc(db, 'holidays', id));
      if (holidaySnap.exists()) {
        fetchedHoliday = { ...fetchedHoliday, ...holidaySnap.data() };
      }

      const dealsCacheId = `deal-${slug}-${date}`;
      const dealsSnap = await getDoc(doc(db, 'holiday_deals', dealsCacheId));
      if (dealsSnap.exists()) {
        fetchedHoliday.deals = dealsSnap.data().deals || [];
      }

      const historySnap = await getDoc(doc(db, 'holiday_history', `history-${slug}`));
      if (historySnap.exists()) {
        fetchedHoliday.history = historySnap.data().text || '';
      } else {
        const localData = (holidayContent as any)[slug];
        if (localData && localData.history) {
          fetchedHoliday.history = localData.history;
        }
      }

      const factSnap = await getDoc(doc(db, 'holiday_facts', `fact-${slug}`));
      if (factSnap.exists()) {
        fetchedHoliday.fact = factSnap.data().text || '';
      } else {
        const localData = (holidayContent as any)[slug];
        if (localData && localData.fact) {
          fetchedHoliday.fact = localData.fact;
        }
      }

      const imageSnap = await getDoc(doc(db, 'holiday_images', `image-${slug}`));
      if (imageSnap.exists()) {
        const data = imageSnap.data();
        fetchedHoliday.customImageUrl = data.imageUrl || '';
        fetchedHoliday.customStoragePath = data.storagePath || '';
        fetchedHoliday.customImagePosition = data.imagePosition || '50% 50%';
        
        const pos = data.imagePosition || '50% 50%';
        const yPart = pos.split(' ')[1] || '50%';
        const yVal = parseInt(yPart.replace('%', ''), 10);
        fetchedHoliday.tempYPosition = isNaN(yVal) ? 50 : yVal;
      } else {
        const localData = (holidayContent as any)[slug];
        if (localData && localData.hasImage) {
          const imgFilename = slug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : slug;
          fetchedHoliday.customImageUrl = `/holiday-images/${imgFilename}.jpg?v=2`;
        }
        fetchedHoliday.customImagePosition = '50% 50%';
        fetchedHoliday.tempYPosition = 50;
      }

      setNewHoliday(fetchedHoliday);
      setEditingId(id);
    } catch (err: any) {
      console.error("Error loading holiday details:", err);
      setErrorDetails("Failed to load holiday details. Please try again.");
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const getSearchResults = () => {
    if (searchVal.trim().length < 2) return [];
    const queryStr = searchVal.toLowerCase().trim();
    const results: any[] = [];
    
    Object.entries(nationalRegistry).forEach(([mmDd, names]) => {
      names.forEach(name => {
        if (name.toLowerCase().includes(queryStr)) {
          results.push({
            name,
            date: `2026-${mmDd}`,
            source: 'Registry',
            isRegistry: true
          });
        }
      });
    });

    const float2026 = floatingHolidays[2026] || [];
    float2026.forEach(fh => {
      if (fh.name.toLowerCase().includes(queryStr)) {
        const mm = (fh.month + 1).toString().padStart(2, '0');
        const dd = fh.dayOfMonth.toString().padStart(2, '0');
        results.push({
          name: fh.name,
          date: `2026-${mm}-${dd}`,
          source: 'Floating',
          isFloating: true
        });
      }
    });

    manualHolidays.forEach(mh => {
      if (mh.name.toLowerCase().includes(queryStr)) {
        results.push({
          ...mh,
          source: 'Override',
          isOverride: true
        });
      }
    });

    const deduped: any[] = [];
    const seenKeys = new Set<string>();

    const sortedResults = [...results].sort((a, b) => {
      const scoreA = a.isOverride ? 3 : a.isFloating ? 2 : 1;
      const scoreB = b.isOverride ? 3 : b.isFloating ? 2 : 1;
      return scoreB - scoreA;
    });

    sortedResults.forEach(item => {
      const key = `${item.name.toLowerCase()}-${item.date}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        deduped.push(item);
      }
    });

    return deduped.slice(0, 10);
  };

  const handleSaveHoliday = async () => {
    if (!newHoliday.name || !newHoliday.date) return;
    try {
      const slug = newHoliday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      // Clean up properties not in Firestore schema before saving
      const { customImageUrl, customStoragePath, customImagePosition, tempYPosition, ...cleanHoliday } = newHoliday;
      
      const id = `${newHoliday.date}-${newHoliday.name?.toLowerCase().replace(/\s+/g, '-')}`;
      
      // Remove any undefined properties from cleanHoliday before saving to Firestore
      const dbHoliday: any = {};
      Object.keys(cleanHoliday).forEach(key => {
        const val = (cleanHoliday as any)[key];
        if (val !== undefined) {
          dbHoliday[key] = val;
        }
      });

      await setDoc(doc(db, 'holidays', id), {
        ...dbHoliday,
        id,
        createdAt: serverTimestamp()
      });

      const dealCacheId = `deal-${slug}-${newHoliday.date}`;
      if (newHoliday.deals && newHoliday.deals.length > 0) {
        // Strip any undefined from deal objects
        const cleanedDeals = newHoliday.deals.map(deal => {
          const d: any = {
            store: deal.store,
            offer: deal.offer,
            type: deal.type
          };
          if (deal.code) d.code = deal.code;
          if (deal.link) d.link = deal.link;
          return d;
        });

        await setDoc(doc(db, 'holiday_deals', dealCacheId), {
          deals: cleanedDeals,
          holidayName: newHoliday.name,
          date: newHoliday.date,
          updatedAt: serverTimestamp()
        });
      } else {
        await deleteDoc(doc(db, 'holiday_deals', dealCacheId));
      }

      if (newHoliday.history) {
        await setDoc(doc(db, 'holiday_history', `history-${slug}`), {
          text: newHoliday.history,
          holidayName: newHoliday.name,
          updatedAt: serverTimestamp()
        });
      } else {
        await deleteDoc(doc(db, 'holiday_history', `history-${slug}`));
      }

      if (newHoliday.fact) {
        await setDoc(doc(db, 'holiday_facts', `fact-${slug}`), {
          text: newHoliday.fact,
          holidayName: newHoliday.name,
          updatedAt: serverTimestamp()
        });
      } else {
        await deleteDoc(doc(db, 'holiday_facts', `fact-${slug}`));
      }

      // Save custom image details
      const imageDocId = `image-${slug}`;
      if (newHoliday.customImageUrl) {
        await setDoc(doc(db, 'holiday_images', imageDocId), {
          imageUrl: newHoliday.customImageUrl,
          storagePath: newHoliday.customStoragePath || '',
          imagePosition: newHoliday.customImagePosition || '50% 50%',
          updatedAt: new Date().toISOString(),
          updatedBy: 'admin'
        });
      } else {
        await deleteDoc(doc(db, 'holiday_images', imageDocId));
      }

      // Clear localStorage cache for this holiday so the details page immediately updates
      try {
        localStorage.removeItem(`ndq_deals_${id}`);
        localStorage.removeItem(`ndq_deals_local-${newHoliday.date}-${slug}`);
      } catch (e) {
        console.warn("Could not clear localStorage deals cache:", e);
      }

      setShowOverride(false);
      setEditingId(null);
      setNewHoliday({
        name: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        description: '',
        categories: ['General'],
        emoji: '🎉',
        themeGradient: 'steel',
        isFoodDeal: false,
        isRetailDeal: false,
        isFreeEvent: false,
        isKidFriendly: false,
        deals: [],
        history: '',
        fact: '',
        customImageUrl: '',
        customStoragePath: '',
        customImagePosition: '50% 50%',
        tempYPosition: 50
      });
      setCustomDealLink('');

      alert('Holiday details saved successfully!');
    } catch (err: any) {
      console.error(err);
      alert(`Save failed: ${err.message || err}`);
    }
  };
  // ── Deal Refresh Handlers ──
  const getHolidaysForDate = useCallback((dateStr: string): string[] => {
    if (!dateStr) return [];
    const [y, m, d] = dateStr.split('-').map(Number);
    const mmDd = `${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const found: string[] = [];
    if ((nationalRegistry as any)[mmDd]) {
      found.push(...(nationalRegistry as any)[mmDd]);
    }
    const yearFloats = (floatingHolidays as any)[y] || [];
    yearFloats.forEach((fh: any) => {
      if (fh.month === m - 1 && fh.dayOfMonth === d) found.push(fh.name);
    });
    return found;
  }, []);

  useEffect(() => {
    setDealsDateHolidays(getHolidaysForDate(dealsDate));
    setDealsSyncStatus({});
    setDealsSyncResult({});
    setDealsSyncError({});
  }, [dealsDate, getHolidaysForDate]);

  const FORCE_SYNC_URL = 'https://forcesyncdeals-xtoctcag7q-uc.a.run.app';

  const handleRefreshDeals = async (holidayName: string) => {
    const slug = holidayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    setDealsSyncStatus(prev => ({ ...prev, [slug]: 'loading' }));
    setDealsSyncError(prev => ({ ...prev, [slug]: '' }));

    try {
      // Delete the cached doc first so forceSyncDeals regenerates it fresh
      const dealCacheId = `deal-${slug}-${dealsDate}`;
      try { await deleteDoc(doc(db, 'holiday_deals', dealCacheId)); } catch (_) {}

      const res = await fetch(`${FORCE_SYNC_URL}?date=${dealsDate}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `HTTP ${res.status}`);
      }

      // Read the freshly written Firestore doc
      const freshSnap = await getDoc(doc(db, 'holiday_deals', dealCacheId));
      const freshDeals = freshSnap.exists() ? freshSnap.data().deals || [] : [];

      setDealsSyncResult(prev => ({ ...prev, [slug]: freshDeals }));
      setDealsSyncStatus(prev => ({ ...prev, [slug]: 'success' }));

      // Clear client-side localStorage cache
      try { localStorage.removeItem(`ndq_deals_${dealsDate}-${slug}`); } catch (_) {}
    } catch (err: any) {
      setDealsSyncStatus(prev => ({ ...prev, [slug]: 'error' }));
      setDealsSyncError(prev => ({ ...prev, [slug]: err.message || 'Unknown error' }));
    }
  };

  const handleRefreshAllDeals = async () => {
    setIsSyncingAll(true);
    for (const name of dealsDateHolidays) {
      await handleRefreshDeals(name);
    }
    setIsSyncingAll(false);
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-4">
        <div className="bg-rose-50 p-6 rounded-full mb-6">
          <Shield className="w-12 h-12 text-rose-500" />
        </div>
        <h1 className="text-3xl font-black mb-2">Access Restricted</h1>
        <p className="text-slate-500 max-w-md">The National Day Quest internal control system is only available to verified administrators.</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 space-y-12">
      {/* Admin Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="bg-indigo-600 p-4 rounded-3xl shadow-xl shadow-indigo-100 italic font-black text-white text-2xl">
            DQ
          </div>
          <div>
            <h1 className="text-5xl font-black text-slate-900 tracking-tight">System Control</h1>
            <p className="text-slate-900 mt-1 text-lg font-medium">Central hub for platform integrity and data overrides.</p>
          </div>
        </div>
        <div className="flex bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm overflow-x-auto">
           {(['moderation', 'content', 'users', 'holidays', 'messages', 'deals'] as const).map(tab => (
             <button
               key={tab}
               onClick={() => setActiveTab(tab)}
               className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 whitespace-nowrap ${
                 activeTab === tab
                   ? tab === 'deals' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
                   : 'text-slate-400 hover:text-slate-900'
               }`}
             >
               {tab === 'deals' && <Zap className="w-3 h-3" />}
               {tab}
               {tab === 'moderation' && allPosts.filter(p => p.status === 'flagged').length > 0 && (
                 <span className="bg-rose-500 text-white text-[8px] px-1.5 py-0.5 rounded-full">{allPosts.filter(p => p.status === 'flagged').length}</span>
               )}
               {tab === 'messages' && messages.filter(m => m.status === 'unread').length > 0 && (
                 <span className="bg-amber-500 text-white text-[8px] px-1.5 py-0.5 rounded-full">{messages.filter(m => m.status === 'unread').length}</span>
               )}
             </button>
           ))}
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-indigo-600 uppercase tracking-widest mb-2">Celebrators</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{users.length}</span>
            <Users className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-rose-600 uppercase tracking-widest mb-2">Shared Moments</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{allPosts.length}</span>
            <ImageIcon className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-2">Flagged Content</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{allPosts.filter(p => p.status === 'flagged').length}</span>
            <Flag className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-amber-600 uppercase tracking-widest mb-2">Unread Messages</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{messages.filter(m => m.status === 'unread').length}</span>
            <Mail className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bg-indigo-900 rounded-4xl p-8 text-white flex flex-col justify-center shadow-xl shadow-indigo-100">
          <p className="text-xs font-black opacity-90 uppercase tracking-widest mb-1">Status</p>
          <p className="text-2xl font-black">All Systems <br/>Optimal</p>
        </div>
      </div>

      {/* Main Action Area */}
      <div className="bento-card overflow-hidden">
        {activeTab === 'moderation' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-rose-50/20">
              <div>
                <h2 className="text-2xl font-black text-slate-900">Moderation Queue</h2>
                <p className="text-xs font-bold text-rose-500 uppercase tracking-widest mt-1">Action Required</p>
              </div>
              <div className="text-[10px] font-black text-slate-400 bg-white px-3 py-1 rounded-full border border-slate-100 uppercase tracking-widest">
                {allPosts.filter(p => p.status === 'flagged').length} Items Flagged
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Author</th>
                    <th className="px-10 py-6">Evidence</th>
                    <th className="px-10 py-6 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {allPosts.filter(p => p.status === 'flagged').map((post) => (
                    <tr key={post.id} className="hover:bg-rose-50/30 transition-colors">
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-3">
                          <img src={post.userPhotoURL} className="w-10 h-10 rounded-full border border-slate-100" />
                          <div className="flex flex-col">
                            <span className="text-sm font-black text-slate-900">{post.userDisplayName}</span>
                            <span className="text-[10px] font-bold text-slate-400">ID: {post.userId.slice(0, 8)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-4 group/item cursor-zoom-in">
                          <div className="relative">
                            <img src={post.imageUrl} className="w-20 h-20 rounded-2xl object-cover shadow-sm group-hover/item:scale-110 transition-transform" />
                            <div className="absolute inset-0 bg-rose-500/10 rounded-2xl" />
                          </div>
                          <div className="max-w-[300px]">
                            <p className="text-xs text-slate-600 font-bold leading-relaxed italic">"{post.caption}"</p>
                            <p className="text-[10px] text-slate-400 mt-1 uppercase font-black tracking-tighter">Event: {post.holidayName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end gap-3">
                           <button 
                            onClick={() => handleStatusUpdate(post.id, 'published')} 
                            className="flex items-center gap-2 bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-black hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                           >
                             <CheckCircle className="w-4 h-4" />
                             Approve
                           </button>
                           <button 
                            onClick={() => handleDeletePost(post.id)} 
                            className="flex items-center gap-2 bg-rose-50 border-2 border-rose-100 text-rose-600 px-5 py-2.5 rounded-xl text-xs font-black hover:bg-rose-600 hover:text-white transition-all"
                           >
                             <Trash2 className="w-4 h-4" />
                             Delete
                           </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {allPosts.filter(p => p.status === 'flagged').length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-10 py-20 text-center">
                        <div className="bg-emerald-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                          <CheckCircle className="w-8 h-8 text-emerald-500" />
                        </div>
                        <h3 className="text-lg font-black text-slate-900">Queue Clear</h3>
                        <p className="text-sm font-medium text-slate-400 mt-1">All content currently meets community guidelines.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'content' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-slate-50/20">
              <h2 className="text-2xl font-black text-slate-900">Feed Moderation</h2>
              <div className="text-[10px] font-black text-slate-400 bg-white px-3 py-1 rounded-full border border-slate-100 uppercase tracking-widest">
                Latest 100 Moments
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Author</th>
                    <th className="px-10 py-6">Content</th>
                    <th className="px-10 py-6">Status</th>
                    <th className="px-10 py-6 text-right">Sanitize</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {allPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-3">
                          <img src={post.userPhotoURL} className="w-10 h-10 rounded-full border border-slate-100" />
                          <span className="text-sm font-black text-slate-900">{post.userDisplayName}</span>
                        </div>
                      </td>
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-4 group/item cursor-zoom-in">
                          <img src={post.imageUrl} className="w-16 h-16 rounded-2xl object-cover shadow-sm group-hover/item:scale-110 transition-transform" />
                          <p className="text-xs text-slate-500 italic max-w-[200px] line-clamp-2">"{post.caption}"</p>
                        </div>
                      </td>
                      <td className="px-10 py-6">
                        <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                          post.status === 'published' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-100'
                        }`}>
                          {post.status}
                        </span>
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end gap-2">
                           <button onClick={() => handleStatusUpdate(post.id, post.status === 'published' ? 'flagged' : 'published')} className="p-3 hover:bg-slate-100 rounded-2xl transition-colors">
                             {post.status === 'published' ? <Flag className="w-5 h-5 text-rose-400" /> : <CheckCircle className="w-5 h-5 text-emerald-500" />}
                           </button>
                           <button onClick={() => handleDeletePost(post.id)} className="p-3 hover:bg-rose-50 text-rose-500 rounded-2xl transition-colors">
                             <Trash2 className="w-5 h-5" />
                           </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 bg-slate-50/20">
              <h2 className="text-2xl font-black text-slate-900">User Management</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Celebrator</th>
                    <th className="px-10 py-6">Email</th>
                    <th className="px-10 py-6">Access Level</th>
                    <th className="px-10 py-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-10 py-6 font-bold text-slate-900">{u.displayName}</td>
                      <td className="px-10 py-6 text-sm text-slate-500">{u.email}</td>
                      <td className="px-10 py-6">
                        <span className={`px-4 py-1.5 rounded-full text-[10px] font-black border ${
                          u.role === 'admin' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {u.role.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end items-center gap-3">
                          <button 
                            onClick={() => handleUpdateRole(u.uid, u.role === 'admin' ? 'user' : 'admin')}
                            className="px-4 py-2 border-2 border-slate-200 rounded-xl text-xs font-black hover:bg-slate-900 hover:text-white transition-all whitespace-nowrap"
                          >
                            Toggle Admin
                          </button>
                          <button 
                            onClick={() => handleDeleteUser(u.uid)}
                            className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm flex items-center justify-center shrink-0"
                            title="Delete User Profile"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'holidays' && (
          <div className="p-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-10 relative">
               <div>
                 <h2 className="text-3xl font-black text-slate-900">Holiday Overrides</h2>
                 <p className="text-xs font-bold text-indigo-500 uppercase tracking-widest mt-1">Add or edit detail pages</p>
               </div>
               
               <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full md:w-auto">
                 {/* Deep Search Input */}
                 <div className="relative min-w-[280px]">
                   <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                   <input
                     value={searchVal}
                     onChange={e => setSearchVal(e.target.value)}
                     placeholder="Deep Search Holiday to Edit..."
                     className="w-full pl-10 pr-10 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold text-xs"
                   />
                   {searchVal && (
                     <button
                       onClick={() => setSearchVal('')}
                       className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 cursor-pointer"
                     >
                       <X className="w-3.5 h-3.5" />
                     </button>
                   )}
                 </div>

                 <button 
                  onClick={handleAddNewClick}
                  className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-2xl font-black shadow-lg shadow-indigo-100 transition-all cursor-pointer"
                 >
                   <Plus className="w-5 h-5" />
                   Manually Add Day
                 </button>
               </div>
             </div>

             {/* Deep Search Dropdown Results */}
             {searchVal.trim().length >= 2 && (
               <div className="mb-10 bg-white rounded-3xl p-6 border-2 border-indigo-100 shadow-xl relative z-40 animate-in fade-in slide-in-from-top-2 duration-200 text-left">
                 <h3 className="text-xs font-black text-indigo-600 uppercase tracking-widest mb-4">Deep Search Results</h3>
                 <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                   {getSearchResults().map((result, idx) => (
                     <div key={idx} className="flex justify-between items-center p-3 rounded-2xl hover:bg-slate-50 border border-slate-100 transition-all">
                       <div>
                         <div className="font-bold text-slate-900 text-sm">{result.name}</div>
                         <div className="text-xs text-slate-450 mt-0.5">{result.date}</div>
                       </div>
                       <div className="flex items-center gap-3">
                         <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                           result.source === 'Override' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                           result.source === 'Floating' ? 'bg-amber-50 text-amber-700 border-amber-100' :
                           'bg-indigo-50 text-indigo-700 border-indigo-100'
                         }`}>
                           {result.source}
                         </span>
                         <button
                           onClick={() => handleEditHoliday(result.name, result.date)}
                           className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border-none"
                         >
                           Edit Page
                         </button>
                       </div>
                     </div>
                   ))}
                   {getSearchResults().length === 0 && (
                     <div className="text-slate-400 text-center py-6 text-sm italic">No holidays match "{searchVal}"</div>
                   )}
                 </div>
               </div>
             )}

             {/* Loader & Errors for Details Fetching */}
             {isLoadingDetails && (
               <div className="mb-12 bg-white rounded-4xl p-12 border-2 border-indigo-100 shadow-lg text-center flex flex-col items-center justify-center gap-4">
                 <div className="animate-spin rounded-full h-10 w-10 border-4 border-indigo-600 border-t-transparent" />
                 <p className="text-slate-500 font-bold text-sm uppercase tracking-wider">Loading holiday detail parameters...</p>
               </div>
             )}

             {errorDetails && (
               <div className="mb-12 bg-rose-50 border border-rose-200 text-rose-700 rounded-3xl p-6 text-sm font-bold flex justify-between items-center text-left">
                 <span>{errorDetails}</span>
                 <button onClick={() => setErrorDetails(null)} className="p-1 hover:bg-rose-100 rounded-full cursor-pointer">
                   <X className="w-4 h-4" />
                 </button>
               </div>
             )}

             {showOverride && !isLoadingDetails && (
                <div className="mb-12 bg-slate-50 rounded-4xl p-8 border border-slate-200 space-y-6 text-left">
                  {/* Form Title & Edit Status */}
                  <div className="flex justify-between items-center pb-4 border-b border-slate-200">
                    <h3 className="text-xl font-black text-slate-900">
                      {editingId ? `Edit Details: "${newHoliday.name}"` : 'Create Custom Day / Override Details'}
                    </h3>
                    {editingId && (
                      <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                        Editing Mode
                      </span>
                    )}
                  </div>

                  {/* Cover Photo Section */}
                  <div className="space-y-3 pt-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Cover Photo</label>
                    {newHoliday.customImageUrl ? (
                      <div className="space-y-4">
                        <div className="relative w-full h-[180px] md:h-[240px] rounded-3xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100">
                          <img
                            src={newHoliday.customImageUrl}
                            alt="Cover preview"
                            className="w-full h-full object-cover"
                            style={{
                              objectPosition: newHoliday.customImagePosition || '50% 50%'
                            }}
                          />
                          {isUploadingFormImage && (
                            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col items-center justify-center text-white text-xs font-semibold z-20">
                              <div className="animate-spin rounded-full h-8 w-8 border-2 border-white border-t-transparent mb-2" />
                              <span>Uploading Image...</span>
                            </div>
                          )}
                        </div>

                        {/* Reposition vertical slider */}
                        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                          <div className="flex justify-between items-center text-slate-700 text-xs font-black uppercase tracking-wider">
                            <span>Adjust Vertical Position</span>
                            <span className="font-mono text-indigo-600">{newHoliday.tempYPosition ?? 50}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={newHoliday.tempYPosition ?? 50}
                            onChange={(e) => {
                              const y = parseInt(e.target.value, 10);
                              setNewHoliday(prev => ({
                                ...prev,
                                tempYPosition: y,
                                customImagePosition: `50% ${y}%`
                              }));
                            }}
                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                          />
                        </div>

                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => formFileInputRef.current?.click()}
                            className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl text-xs font-black hover:bg-slate-50 transition-all cursor-pointer shadow-sm"
                          >
                            <Upload className="w-4 h-4 text-slate-500" />
                            Change Photo
                          </button>
                          <button
                            type="button"
                            onClick={handleFormImageRemove}
                            className="flex items-center gap-2 bg-rose-550 border border-rose-100 text-rose-600 px-4 py-2.5 rounded-xl text-xs font-black hover:bg-rose-600 hover:text-white transition-all cursor-pointer shadow-sm"
                          >
                            <Trash className="w-4 h-4 text-rose-500" />
                            Remove Cover Photo
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative">
                        <div
                          onClick={() => formFileInputRef.current?.click()}
                          className="border-2 border-dashed border-slate-200 rounded-3xl bg-white hover:bg-slate-50/50 hover:border-indigo-300 transition-all p-10 flex flex-col items-center justify-center gap-3 cursor-pointer group"
                        >
                          <div className="p-3 bg-slate-50 rounded-full border border-slate-100 group-hover:scale-105 transition-transform shadow-sm">
                            <Camera className="w-6 h-6 text-slate-400" />
                          </div>
                          <div className="text-center space-y-1">
                            <span className="text-xs font-black uppercase tracking-wider text-slate-700 block">Add Cover Photo</span>
                            <span className="text-[10px] text-slate-400 block font-medium">JPG, PNG or WebP files accepted</span>
                          </div>
                        </div>
                        {isUploadingFormImage && (
                          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col items-center justify-center text-white text-xs font-semibold rounded-3xl z-20">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-white border-t-transparent mb-2" />
                            <span>Uploading Image...</span>
                          </div>
                        )}
                      </div>
                    )}
                    <input
                      type="file"
                      ref={formFileInputRef}
                      onChange={handleFormImageUpload}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Day Name</label>
                        <input 
                         value={newHoliday.name}
                         onChange={e => setNewHoliday({...newHoliday, name: e.target.value})}
                         placeholder="National Cheeseburger Day"
                         className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                        />
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Date (YYYY-MM-DD)</label>
                        <input 
                         type="date"
                         value={newHoliday.date}
                         onChange={e => setNewHoliday({...newHoliday, date: e.target.value})}
                         className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                        />
                     </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                     <button 
                      type="button"
                      disabled={isGenerating || !newHoliday.name}
                      onClick={handleAutofillDetails}
                      className="flex items-center gap-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 px-5 py-2.5 rounded-2xl text-xs font-black transition-all shadow-sm cursor-pointer border-none"
                     >
                       {isGenerating ? (
                         <>
                           <span className="animate-spin inline-block w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full" />
                           Analyzing with DeepSeek...
                         </>
                       ) : (
                         <>
                           <Sparkles className="w-4 h-4 text-indigo-600" />
                           Autofill Details with DeepSeek
                         </>
                       )}
                     </button>
                     {generationError && (
                       <span className="text-rose-500 text-xs font-bold">{generationError}</span>
                     )}
                  </div>

                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Description</label>
                     <textarea 
                       value={newHoliday.description}
                       onChange={e => setNewHoliday({...newHoliday, description: e.target.value})}
                       rows={3}
                       placeholder="Explain why this day matters..."
                       className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                     />
                  </div>

                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Statistical & Historical Archive (Markdown)</label>
                     <textarea 
                       value={newHoliday.history || ''}
                       onChange={e => setNewHoliday({...newHoliday, history: e.target.value})}
                       rows={8}
                       placeholder="## Historical Significance of..."
                       className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold font-mono text-sm leading-relaxed"
                     />
                  </div>

                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Fun Fact</label>
                     <input 
                       value={newHoliday.fact || ''}
                       onChange={e => setNewHoliday({...newHoliday, fact: e.target.value})}
                       placeholder="Did you know? Cats spend about 70% of their lives sleeping."
                       className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                     />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Emoji</label>
                        <input 
                         value={newHoliday.emoji || ''}
                         onChange={e => setNewHoliday({...newHoliday, emoji: e.target.value})}
                         placeholder="🎉"
                         className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                        />
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Theme Gradient</label>
                        <select
                          value={newHoliday.themeGradient || 'steel'}
                          onChange={e => setNewHoliday({...newHoliday, themeGradient: e.target.value})}
                          className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold bg-white"
                        >
                          <option value="sunset">sunset</option>
                          <option value="emerald">emerald</option>
                          <option value="rose">rose</option>
                          <option value="steel">steel</option>
                          <option value="amber">amber</option>
                          <option value="indigo">indigo</option>
                        </select>
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Categories (Comma Separated)</label>
                        <input 
                         value={newHoliday.categories?.join(', ') || ''}
                         onChange={e => setNewHoliday({...newHoliday, categories: e.target.value.split(',').map(c => c.trim()).filter(Boolean)})}
                         placeholder="General, Animals"
                         className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                        />
                     </div>
                  </div>

                  <div className="flex flex-wrap gap-6 pt-4">
                     <label className="flex items-center gap-2 cursor-pointer">
                       <input type="checkbox" checked={newHoliday.isFoodDeal} onChange={e => setNewHoliday({...newHoliday, isFoodDeal: e.target.checked})} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-indigo-650 focus:ring-indigo-600" />
                       <span className="text-sm font-bold">Food deal active</span>
                     </label>
                     <label className="flex items-center gap-2 cursor-pointer">
                       <input type="checkbox" checked={newHoliday.isRetailDeal} onChange={e => setNewHoliday({...newHoliday, isRetailDeal: e.target.checked})} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-indigo-650 focus:ring-indigo-600" />
                       <span className="text-sm font-bold">Retail sale active</span>
                     </label>
                     <label className="flex items-center gap-2 cursor-pointer">
                       <input type="checkbox" checked={newHoliday.isFreeEvent} onChange={e => setNewHoliday({...newHoliday, isFreeEvent: e.target.checked})} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-indigo-655 focus:ring-indigo-600" />
                       <span className="text-sm font-bold">Free event</span>
                     </label>
                     <label className="flex items-center gap-2 cursor-pointer">
                       <input type="checkbox" checked={newHoliday.isKidFriendly} onChange={e => setNewHoliday({...newHoliday, isKidFriendly: e.target.checked})} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-indigo-655 focus:ring-indigo-600" />
                       <span className="text-sm font-bold">Kid friendly</span>
                     </label>
                  </div>

                  {/* Deals Section */}
                  <div className="space-y-4 pt-4 border-t border-slate-200">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Active Loot & Deals</label>
                    
                    {newHoliday.deals && newHoliday.deals.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3 max-h-[300px] overflow-y-auto pr-2">
                        {newHoliday.deals.map((deal, idx) => (
                          <div key={idx} className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                            <div className="space-y-1">
                              <span className="text-xs font-black text-indigo-600 uppercase tracking-widest">{deal.type} deal</span>
                              <div className="font-bold text-slate-900 text-sm">{deal.store}</div>
                              <div className="text-xs text-slate-500 font-medium">{deal.offer}</div>
                              {deal.code && <div className="text-[10px] font-bold text-slate-400">Code: <code className="bg-slate-100 px-1.5 py-0.5 rounded">{deal.code}</code></div>}
                              {deal.link && <div className="text-[10px] font-bold text-slate-400">Link: <a href={deal.link} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">{deal.link}</a></div>}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const updatedDeals = [...(newHoliday.deals || [])];
                                updatedDeals.splice(idx, 1);
                                setNewHoliday({ ...newHoliday, deals: updatedDeals });
                              }}
                              className="text-xs font-bold text-rose-500 hover:text-rose-700 hover:bg-rose-55 px-3 py-1.5 rounded-xl transition-all cursor-pointer border-none bg-transparent"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic text-xs">No deals active or generated for this holiday yet.</p>
                    )}

                    {/* Add Custom Deal Form Sub-section */}
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-4">
                      <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-700">Add Custom Offer</h4>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="space-y-1 md:col-span-1">
                          <label className="text-[9px] font-black uppercase tracking-wider text-slate-400">Store</label>
                          <input
                            value={customDealStore}
                            onChange={e => setCustomDealStore(e.target.value)}
                            placeholder="Store Name"
                            className="w-full px-4 py-2.5 rounded-xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold text-xs"
                          />
                        </div>
                        <div className="space-y-1 md:col-span-2">
                          <label className="text-[9px] font-black uppercase tracking-wider text-slate-400">Offer Detail</label>
                          <input
                            value={customDealOffer}
                            onChange={e => setCustomDealOffer(e.target.value)}
                            placeholder="e.g. BOGO free, 20% off all supplies"
                            className="w-full px-4 py-2.5 rounded-xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2 md:col-span-1">
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase tracking-wider text-slate-400">Promo Code</label>
                            <input
                              value={customDealCode}
                              onChange={e => setCustomDealCode(e.target.value)}
                              placeholder="Optional"
                              className="w-full px-3 py-2.5 rounded-xl border-none ring-2 ring-slate-100 focus:ring-indigo-650 transition-all font-bold text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase tracking-wider text-slate-400">Platform</label>
                            <select
                              value={customDealType}
                              onChange={e => setCustomDealType(e.target.value as any)}
                              className="w-full px-2 py-2.5 rounded-xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold text-xs bg-white"
                            >
                              <option value="online">Online</option>
                              <option value="in-store">In-Store</option>
                              <option value="app-only">App-Only</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1 pt-1">
                        <label className="text-[9px] font-black uppercase tracking-wider text-slate-400">Deal URL / Link</label>
                        <input
                          value={customDealLink}
                          onChange={e => setCustomDealLink(e.target.value)}
                          placeholder="https://www.store.com/deal-link (Optional)"
                          className="w-full px-4 py-2.5 rounded-xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold text-xs"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddCustomDeal}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-5 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer border-none"
                      >
                        + Add Offer to List
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-4 pt-6">
                     <button onClick={handleSaveHoliday} className="bg-slate-900 text-white px-8 py-3 rounded-2xl font-black flex items-center gap-2 hover:shadow-lg transition-all cursor-pointer border-none">
                       <Save className="w-5 h-5" />
                       Save Override
                     </button>
                     <button 
                      onClick={() => {
                        setShowOverride(false);
                        setEditingId(null);
                      }} 
                      className="bg-white border-2 border-slate-200 text-slate-600 px-8 py-3 rounded-2xl font-black cursor-pointer"
                     >
                       Cancel
                     </button>
                     {editingId && (
                       <button
                         type="button"
                         onClick={async () => {
                           await handleDeleteOverride(editingId, newHoliday.name, newHoliday.date);
                           setShowOverride(false);
                           setEditingId(null);
                           setNewHoliday({
                             name: '',
                             date: format(new Date(), 'yyyy-MM-dd'),
                             description: '',
                             categories: ['General'],
                             emoji: '🎉',
                             themeGradient: 'steel',
                             isFoodDeal: false,
                             isRetailDeal: false,
                             isFreeEvent: false,
                             isKidFriendly: false,
                             deals: [],
                             history: '',
                             fact: '',
                             customImageUrl: '',
                             customStoragePath: '',
                             customImagePosition: '50% 50%',
                             tempYPosition: 50
                           });
                         }}
                         className="bg-rose-600 hover:bg-rose-700 text-white px-8 py-3 rounded-2xl font-black flex items-center gap-2 transition-all cursor-pointer border-none ml-auto"
                       >
                         <Trash2 className="w-5 h-5" />
                         Delete Event
                       </button>
                     )}
                  </div>
                </div>
              )}
             {manualHolidays.filter(h => !h.isDeleted).length > 0 ? (
                <div className="mt-8 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm text-left">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          <th className="px-8 py-5">Day Name</th>
                          <th className="px-8 py-5">Date Override</th>
                          <th className="px-8 py-5">Features</th>
                          <th className="px-8 py-5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {manualHolidays.filter(h => !h.isDeleted).map((h) => (
                          <tr key={h.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-8 py-5">
                              <div className="font-black text-slate-900 text-sm">{h.name}</div>
                              {h.description && (
                                <div className="text-xs text-slate-400 font-medium max-w-md line-clamp-1 mt-0.5">{h.description}</div>
                              )}
                            </td>
                            <td className="px-8 py-5 text-xs font-bold text-indigo-600">{h.date}</td>
                            <td className="px-8 py-5">
                              <div className="flex gap-2">
                                {h.isFoodDeal && (
                                  <span className="bg-amber-50 text-amber-700 px-2.5 py-1 border border-amber-100 rounded-full text-[9px] font-black uppercase tracking-wider">
                                    Food Deal
                                  </span>
                                )}
                                {h.isRetailDeal && (
                                  <span className="bg-emerald-50 text-emerald-700 px-2.5 py-1 border border-emerald-100 rounded-full text-[9px] font-black uppercase tracking-wider">
                                    Retail Deal
                                  </span>
                                )}
                                {!h.isFoodDeal && !h.isRetailDeal && (
                                  <span className="text-slate-400 text-[10px] font-black uppercase tracking-widest bg-slate-50 px-2.5 py-1 rounded-full border border-slate-100">Standard</span>
                                )}
                              </div>
                            </td>
                            <td className="px-8 py-5 text-right">
                              <button
                                onClick={() => handleDeleteOverride(h.id, h.name, h.date)}
                                className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm"
                                title="Delete Override"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="bg-indigo-50/50 p-12 rounded-4xl border-2 border-dashed border-indigo-200 text-center">
                   <div className="bg-white w-16 h-16 rounded-3xl shadow-md flex items-center justify-center mx-auto mb-6">
                     <CalendarIcon className="text-indigo-600 w-8 h-8" />
                   </div>
                   <h3 className="text-xl font-black text-slate-900">Database Overrides Active</h3>
                   <p className="text-slate-500 mt-2 max-w-sm mx-auto tracking-tight leading-relaxed">
                     Manual holidays added here will take precedence over generated data and show up globally for all users.
                   </p>
                </div>
              )}
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-slate-50/20">
              <div>
                <h2 className="text-2xl font-black text-slate-900">Contact Messages</h2>
                <p className="text-xs font-bold text-amber-500 uppercase tracking-widest mt-1">Visitor Inquiries</p>
              </div>
              <div className="text-[10px] font-black text-slate-400 bg-white px-3 py-1 rounded-full border border-slate-100 uppercase tracking-widest">
                {messages.length} Messages Total
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Sender Info</th>
                    <th className="px-10 py-6">Message Content</th>
                    <th className="px-10 py-6">Received</th>
                    <th className="px-10 py-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {messages.map((msg) => (
                    <tr key={msg.id} className={`hover:bg-slate-50/30 transition-colors ${msg.status === 'unread' ? 'bg-amber-50/10 font-medium' : ''}`}>
                      <td className="px-10 py-6">
                        <div className="flex flex-col">
                          <span className="text-sm font-black text-slate-900">{msg.name}</span>
                          <a href={`mailto:${msg.email}`} className="text-xs text-indigo-600 hover:underline">{msg.email}</a>
                        </div>
                      </td>
                      <td className="px-10 py-6 max-w-xs md:max-w-md">
                        <div className="max-h-24 overflow-y-auto pr-2 text-xs text-slate-650 leading-relaxed whitespace-pre-wrap break-all md:break-words">
                          {msg.message}
                        </div>
                      </td>
                      <td className="px-10 py-6 text-xs text-slate-400 font-medium">
                        {msg.createdAt?.seconds ? format(new Date(msg.createdAt.seconds * 1000), 'MMM d, yyyy h:mm a') : 'Just now'}
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end items-center gap-2">
                          <button
                            onClick={() => handleToggleMessageRead(msg.id, msg.status)}
                            className={`px-4 py-2 rounded-xl text-xs font-black border transition-all ${
                              msg.status === 'read' ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200' : 'bg-amber-500 border-amber-500 text-white hover:bg-amber-600'
                            }`}
                          >
                            {msg.status === 'read' ? 'Mark Unread' : 'Mark Read'}
                          </button>
                          <button
                            onClick={() => handleDeleteMessage(msg.id)}
                            className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {messages.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-10 py-20 text-center">
                        <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Mail className="w-8 h-8 text-slate-400" />
                        </div>
                        <h3 className="text-lg font-black text-slate-900">No Messages</h3>
                        <p className="text-sm font-medium text-slate-400 mt-1">You haven't received any contact form inquiries yet.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {activeTab === 'deals' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="p-8 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-emerald-50/30">
              <div>
                <h2 className="text-2xl font-black text-slate-900 flex items-center gap-2">
                  <Zap className="w-6 h-6 text-emerald-500" />
                  Live Deals Refresh
                </h2>
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-widest mt-1">Tavily → Kimi K2 Pipeline</p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm">
                  <CalendarIcon className="w-4 h-4 text-slate-400" />
                  <input
                    type="date"
                    value={dealsDate}
                    onChange={e => setDealsDate(e.target.value)}
                    className="text-sm font-bold text-slate-900 outline-none bg-transparent"
                    id="deals-date-picker"
                  />
                </div>
                <button
                  id="admin-refresh-all-deals-btn"
                  onClick={handleRefreshAllDeals}
                  disabled={isSyncingAll || dealsDateHolidays.length === 0}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-emerald-500/20"
                >
                  {isSyncingAll
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Syncing All...</>
                    : <><RefreshCw className="w-4 h-4" /> Refresh All</>}
                </button>
              </div>
            </div>

            {/* Holiday List */}
            <div className="p-6 space-y-4">
              {dealsDateHolidays.length === 0 ? (
                <div className="text-center py-20">
                  <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CalendarIcon className="w-8 h-8 text-slate-300" />
                  </div>
                  <h3 className="text-lg font-black text-slate-900">No holidays on this date</h3>
                  <p className="text-sm font-medium text-slate-400 mt-1">Pick a different date to see active holidays.</p>
                </div>
              ) : (
                dealsDateHolidays.map(name => {
                  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                  const status = dealsSyncStatus[slug] || 'idle';
                  const deals = dealsSyncResult[slug] || [];
                  const errMsg = dealsSyncError[slug] || '';
                  return (
                    <div key={slug} className="bg-white border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
                      {/* Holiday row */}
                      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-50">
                        <div className="flex items-center gap-3">
                          <div className={`w-2.5 h-2.5 rounded-full ${
                            status === 'success' ? 'bg-emerald-400' :
                            status === 'error'   ? 'bg-rose-400' :
                            status === 'loading' ? 'bg-amber-400 animate-pulse' :
                            'bg-slate-200'
                          }`} />
                          <div>
                            <p className="text-sm font-black text-slate-900">{name}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{slug}</p>
                          </div>
                        </div>
                        <button
                          id={`admin-refresh-deal-${slug}`}
                          onClick={() => handleRefreshDeals(name)}
                          disabled={status === 'loading' || isSyncingAll}
                          className="flex items-center gap-2 bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all"
                        >
                          {status === 'loading'
                            ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Fetching...</>
                            : <><Zap className="w-3.5 h-3.5" /> Refresh Deals</>}
                        </button>
                      </div>

                      {/* Status feedback */}
                      {status === 'error' && (
                        <div className="flex items-center gap-2 px-6 py-3 bg-rose-50 border-b border-rose-100">
                          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          <p className="text-xs font-bold text-rose-600">{errMsg}</p>
                        </div>
                      )}
                      {status === 'success' && deals.length === 0 && (
                        <div className="flex items-center gap-2 px-6 py-3 bg-amber-50 border-b border-amber-100">
                          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                          <p className="text-xs font-bold text-amber-600">No deals extracted — check Tavily results or curated fallbacks.</p>
                        </div>
                      )}

                      {/* Deals preview */}
                      {status === 'success' && deals.length > 0 && (
                        <div className="p-4 space-y-2">
                          <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest px-2 pb-1">
                            ✓ {deals.length} deal{deals.length !== 1 ? 's' : ''} synced to Firestore
                          </p>
                          {deals.map((deal: any, i: number) => (
                            <div key={i} className="flex items-start justify-between gap-4 bg-slate-50 rounded-xl px-4 py-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <Tag className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-xs font-black text-slate-900">{deal.store}</p>
                                  <p className="text-xs font-medium text-slate-500 mt-0.5 leading-snug">{deal.offer}</p>
                                  {deal.code && deal.code !== 'No code needed' && (
                                    <span className="inline-block mt-1 bg-emerald-100 text-emerald-700 text-[10px] font-black px-2 py-0.5 rounded-lg tracking-wider">
                                      CODE: {deal.code}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {deal.link && (
                                <a
                                  href={deal.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 text-slate-400 hover:text-slate-900 transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Info footer */}
            <div className="mx-6 mb-6 bg-slate-50 border border-slate-100 rounded-2xl p-5 flex items-start gap-3">
              <Zap className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-black text-slate-900 mb-1">How it works</p>
                <p className="text-xs font-medium text-slate-500 leading-relaxed">
                  Hitting Refresh clears the Firestore cache, calls the <strong>forceSyncDeals</strong> Cloud Function which searches Tavily in real-time (<code>time_range: day</code>), then runs the results through <strong>Kimi K2</strong> using your deterministic extraction guardrails. The fresh deals are written back to Firestore and immediately served to all users.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

