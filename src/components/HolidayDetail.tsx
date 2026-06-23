import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Share2, X, Pizza, MapPin, Tag, Zap, Link as LinkIcon, MessageCircle, Camera, Calendar, BellRing, BellCheck, Handshake, Copy, Check, Upload, Trash, Move, Trophy } from 'lucide-react';
import { isToday, differenceInHours, startOfDay } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { Holiday } from '../types';
import { useAuth } from '../context/AuthContext';
import { getHolidayFacts, fetchRealTimeDeals, getHolidayHistory } from '../services/geminiService';
import { CelebrationItinerary } from './CelebrationItinerary';
import { ReminderModal } from './ReminderModal';
import { Toast } from './Toast';
import { formatToMMDDYYYY, getTimeRemaining, triggerConfetti } from '../lib/utils';
import { getUserReminders, Reminder } from '../services/reminderService';
import { addXP, XP_REWARDS, claimHolidayReward, checkRewardStatus } from '../services/xpService';
import Markdown from 'react-markdown';
import { GlareCard } from './GlareCard';
import { MagneticButton } from './MagneticButton';
import holidayContent from '../data/holidayContent.json';

import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../lib/firebase';

const TwitterIcon = () => (
  <svg className="w-5 h-5 fill-current text-[#1DA1F2]" viewBox="0 0 24 24">
    <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/>
  </svg>
);

const FacebookIcon = () => (
  <svg className="w-5 h-5 fill-current text-[#1877F2]" viewBox="0 0 24 24">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
  </svg>
);

const PinterestIcon = () => (
  <svg className="w-5 h-5 fill-current text-[#BD081C]" viewBox="0 0 24 24">
    <path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.168 1.777 2.168 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.218-.18.299-.412.192-1.527-.714-2.48-2.964-2.48-4.777 0-3.89 2.83-7.461 8.144-7.461 4.275 0 7.6 3.048 7.6 7.124 0 4.25-2.679 7.674-6.398 7.674-1.249 0-2.422-.65-2.823-1.417 0 0-.617 2.357-.766 2.934-.277 1.062-1.029 2.392-1.532 3.208 1.125.345 2.316.536 3.548.536 6.62 0 12-5.378 12-12S18.62 0 12.017 0z"/>
  </svg>
);

const LinkedinIcon = () => (
  <svg className="w-5 h-5 fill-current text-[#0A66C2]" viewBox="0 0 24 24">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z"/>
  </svg>
);

interface HolidayDetailProps {
  holiday: Holiday;
  onClose: () => void;
}

export const HolidayDetail: React.FC<HolidayDetailProps> = ({ holiday, onClose }) => {
  const { user, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const modalRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customStoragePath, setCustomStoragePath] = useState<string | null>(null);
  const [customImagePosition, setCustomImagePosition] = useState<string>('50% 50%');
  const [isRepositioning, setIsRepositioning] = useState(false);
  const [tempYPosition, setTempYPosition] = useState(50);
  const [savingPosition, setSavingPosition] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showEditDropdown, setShowEditDropdown] = useState(false);
  const [holidayFacts, setHolidayFacts] = useState<string>('');
  const [holidayHistory, setHolidayHistory] = useState<string>('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [realTimeDeals, setRealTimeDeals] = useState<any[]>([]);
  const [fetchingDeals, setFetchingDeals] = useState(false);
  const [dealsFetched, setDealsFetched] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showItinerary, setShowItinerary] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [activeReminders, setActiveReminders] = useState<Reminder[]>([]);
  const [timeLeft, setTimeLeft] = useState(getTimeRemaining(holiday.date));
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; duration?: number } | null>(null);
  const [allianceClaimed, setAllianceClaimed] = useState(false);
  const [shareXClaimed, setShareXClaimed] = useState(false);
  const [shareFbClaimed, setShareFbClaimed] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedDescription, setCopiedDescription] = useState(false);
  const [copiedHistory, setCopiedHistory] = useState(false);
  const [isMobile, setIsMobile] = useState(() => {
    return typeof window !== 'undefined' ? window.innerWidth < 768 : false;
  });
  const [animationComplete, setAnimationComplete] = useState(false);
  const [showHamburgerCelebration, setShowHamburgerCelebration] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowEditDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchCustomImage = async () => {
      try {
        const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const docRef = doc(db, 'holiday_images', `image-${slug}`);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && active) {
          const data = docSnap.data();
          setCustomImageUrl(data.imageUrl || null);
          setCustomStoragePath(data.storagePath || null);
          const pos = data.imagePosition || '50% 50%';
          setCustomImagePosition(pos);
          
          // Parse Y percentage (e.g. "50% 30%" -> 30)
          const yPart = pos.split(' ')[1] || '50%';
          const yVal = parseInt(yPart.replace('%', ''), 10);
          setTempYPosition(isNaN(yVal) ? 50 : yVal);
        } else if (active) {
          setCustomImageUrl(null);
          setCustomStoragePath(null);
          setCustomImagePosition('50% 50%');
          setTempYPosition(50);
        }
      } catch (err) {
        console.warn("Error fetching custom holiday image:", err);
      }
    };
    fetchCustomImage();
    return () => {
      active = false;
    };
  }, [holiday.name]);

  useEffect(() => {
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const localData = (holidayContent as any)[slug] || {};
    const hasGeneratedImage = localData.hasImage === true;

    let imgSrc: string | null = null;
    if (customImageUrl) {
      imgSrc = customImageUrl;
    } else if (hasGeneratedImage) {
      const imgFilename = slug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : slug;
      // Prefer WebP (smaller/faster), fall back to jpg for older generated images
      const fmt = localData.imageFormat === 'webp' ? 'webp' : 'jpg';
      imgSrc = `/holiday-images/${imgFilename}.${fmt}`;
    } else if (holiday.name.toLowerCase().includes('hamburger')) {
      imgSrc = "/hamburger-day-og.jpg";
    } else if (holiday.name.toLowerCase().includes('brisket')) {
      imgSrc = "/brisket-day-og.jpg";
    } else if (holiday.name.toLowerCase().includes('amnesty')) {
      imgSrc = "/amnesty-day-og.jpg";
    }

    const absoluteImgUrl = imgSrc
      ? (imgSrc.startsWith('http') ? imgSrc : `${window.location.origin}${imgSrc}`)
      : 'https://nationaldayquest.com/logo_transparent.png';

    const updateMetaTag = (selector: string, attributeName: string, attributeValue: string, content: string) => {
      let element = document.querySelector(selector);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attributeName, attributeValue);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    const ogImgUrl = `https://nationaldayquest.com/api/og-image?bg=${encodeURIComponent(absoluteImgUrl)}&text=${encodeURIComponent(holiday.name)}`;
    updateMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImgUrl);
    const ogImgW = '1200';
    const ogImgH = '630';
    updateMetaTag('meta[property="og:image:width"]',  'property', 'og:image:width',  ogImgW);
    updateMetaTag('meta[property="og:image:height"]', 'property', 'og:image:height', ogImgH);
    updateMetaTag('meta[property="og:image:type"]', 'property', 'og:image:type', 'image/jpeg');
    updateMetaTag('meta[property="og:image:alt"]', 'property', 'og:image:alt', holiday.name);
    updateMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', absoluteImgUrl);
    updateMetaTag('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', holiday.name);

    const formattedDate = formatToMMDDYYYY(holiday.date);
    const seoTitle = `${holiday.name} | ${formattedDate} | National Day Quest`;
    const cleanDescription = holiday.description.replace(/Tap details to learn more!/gi, '').trim();

    document.title = seoTitle;
    updateMetaTag('meta[property="og:title"]', 'property', 'og:title', seoTitle);
    updateMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', seoTitle);
    updateMetaTag('meta[name="description"]', 'name', 'description', cleanDescription);
    updateMetaTag('meta[property="og:description"]', 'property', 'og:description', cleanDescription);

    const pageUrl = `${window.location.origin}/${holiday.date}/${slug}`;
    updateMetaTag('meta[property="og:url"]', 'property', 'og:url', pageUrl);

    return () => {
      document.title = `What national day is today? ${formattedDate}`;
      updateMetaTag('meta[property="og:image"]', 'property', 'og:image', 'https://nationaldayquest.com/og-banner.jpg');
      updateMetaTag('meta[property="og:image:type"]', 'property', 'og:image:type', 'image/jpeg');
      updateMetaTag('meta[property="og:image:alt"]', 'property', 'og:image:alt', 'National Day Quest Logo');
      updateMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', 'https://nationaldayquest.com/og-banner.jpg');
      updateMetaTag('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', 'National Day Quest Logo');
      updateMetaTag('meta[property="og:title"]', 'property', 'og:title', `What national day is today? ${formattedDate}`);
      updateMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', `What national day is today? ${formattedDate}`);
      updateMetaTag('meta[property="og:url"]', 'property', 'og:url', `${window.location.origin}/${holiday.date}`);
    };
  }, [holiday.name, holiday.date, customImageUrl]);

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setToast({ message: 'Please select a valid image file.', type: 'error', duration: 3000 });
      return;
    }

    setUploadingImage(true);
    setShowEditDropdown(false);
    
    try {
      const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const storageRefPath = `holiday-images/${slug}-${Date.now()}.jpg`;
      const fileRef = ref(storage, storageRefPath);

      await uploadBytes(fileRef, file);
      const downloadUrl = await getDownloadURL(fileRef);

      if (customStoragePath) {
        try {
          const oldFileRef = ref(storage, customStoragePath);
          await deleteObject(oldFileRef);
        } catch (delErr) {
          console.warn("Failed to delete old custom image:", delErr);
        }
      }

      const docRef = doc(db, 'holiday_images', `image-${slug}`);
      await setDoc(docRef, {
        imageUrl: downloadUrl,
        storagePath: storageRefPath,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.uid || 'admin'
      });

      setCustomImageUrl(downloadUrl);
      setCustomStoragePath(storageRefPath);
      setToast({ message: 'Holiday image replaced successfully!', type: 'success', duration: 3000 });
    } catch (err: any) {
      console.error("Error uploading holiday image:", err);
      setToast({ message: `Upload failed: ${err.message}`, type: 'error', duration: 4000 });
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleImageRemove = async () => {
    if (!confirm('Are you sure you want to remove the custom image and restore the default?')) return;
    
    setUploadingImage(true);
    setShowEditDropdown(false);
    
    try {
      const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      
      if (customStoragePath) {
        try {
          const oldFileRef = ref(storage, customStoragePath);
          await deleteObject(oldFileRef);
        } catch (delErr) {
          console.warn("Failed to delete custom image from Storage:", delErr);
        }
      }

      const docRef = doc(db, 'holiday_images', `image-${slug}`);
      await deleteDoc(docRef);

      setCustomImageUrl(null);
      setCustomStoragePath(null);
      setToast({ message: 'Custom image removed. Default restored.', type: 'success', duration: 3000 });
    } catch (err: any) {
      console.error("Error removing custom image:", err);
      setToast({ message: `Removal failed: ${err.message}`, type: 'error', duration: 4000 });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSavePosition = async () => {
    setSavingPosition(true);
    try {
      const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const docRef = doc(db, 'holiday_images', `image-${slug}`);
      const newPos = `50% ${tempYPosition}%`;
      await setDoc(docRef, {
        imagePosition: newPos,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.uid || 'admin'
      }, { merge: true });

      setCustomImagePosition(newPos);
      setIsRepositioning(false);
      setToast({ message: 'Image position saved successfully!', type: 'success', duration: 1500 });
    } catch (err: any) {
      console.error("Error saving image position:", err);
      setToast({ message: `Failed to save position: ${err.message}`, type: 'error', duration: 3000 });
    } finally {
      setSavingPosition(false);
    }
  };

  useEffect(() => {
    let active = true;
    const isFutureHoliday = getTimeRemaining(holiday.date).total > 0;

    const loadAndFetchDeals = async () => {
      // 1. Check cached deals in localStorage first to keep load times instant (bypass for admin to allow testing edits)
      const cachedDealsStr = !isAdmin ? localStorage.getItem(`ndq_deals_${holiday.id}`) : null;
      if (cachedDealsStr) {
        try {
          const parsed = JSON.parse(cachedDealsStr);
          let deals: any[] = [];
          let isFresh = false;

          if (Array.isArray(parsed)) {
            // Old format doesn't have metadata, force eviction so fresh Kimi deals are fetched
            localStorage.removeItem(`ndq_deals_${holiday.id}`);
          } else if (parsed && parsed.deals && parsed.date === holiday.date) {
            // New format - check if it was cached today AND has real (non-placeholder) deals
            const cachedDate = new Date(parsed.timestamp).toDateString();
            const todayDate = new Date().toDateString();
            const hasRealDeals = Array.isArray(parsed.deals) && parsed.deals.length > 0 && !parsed.deals[0].isPlaceholder;
            if (cachedDate === todayDate && hasRealDeals) {
              deals = parsed.deals;
              isFresh = true;
            } else if (!hasRealDeals) {
              // Evict stale placeholder cache so we can retry Firestore
              localStorage.removeItem(`ndq_deals_${holiday.id}`);
            }
          }

          if (isFresh && deals.length > 0) {
            if (active) {
              setRealTimeDeals(deals);
              setDealsFetched(true);
            }
            return;
          }
        } catch (e) {
          console.error("Error parsing cached deals", e);
        }
      }

      // 2. Load holiday.deals as immediate fallback if present!
      if (holiday.deals && holiday.deals.length > 0) {
        if (active) {
          setRealTimeDeals(holiday.deals);
        }
      } else {
        if (active) {
          setRealTimeDeals([]);
        }
      }

      // 3. If not cached in localStorage, automatically load from Firestore or retrieve from Gemini
      if (!isFutureHoliday) {
        if (active) {
          setFetchingDeals(true);
        }
        try {
          const deals = await fetchRealTimeDeals(holiday.name, holiday.date, holiday.categories, holiday.isFoodDeal, holiday.isRetailDeal);
          if (active) {
            setRealTimeDeals(deals);
            setDealsFetched(true);
            // Only cache real (non-placeholder) deals in localStorage
            const hasRealDeals = deals.length > 0 && !deals[0].isPlaceholder;
            if (hasRealDeals) {
              localStorage.setItem(`ndq_deals_${holiday.id}`, JSON.stringify({
                deals,
                date: holiday.date,
                timestamp: Date.now()
              }));
            }
          }
        } catch (err) {
          console.error("Error fetching deals automatically:", err);
          if (active) {
            setDealsFetched(true);
          }
        } finally {
          if (active) {
            setFetchingDeals(false);
          }
        }
      } else {
        if (active) {
          setDealsFetched(false);
        }
      }
    };

    loadAndFetchDeals();

    // Auto-retry polling: if deals are still placeholder for today's holiday,
    // re-poll Firestore every 60 seconds (up to 10 times) in case the Cloud
    // Function finishes writing after the initial load.
    const todayEST = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    const isToday = holiday.date === todayEST;

    let retryCount = 0;
    const maxRetries = 10;
    let retryInterval: ReturnType<typeof setInterval> | null = null;

    if (isToday && !isFutureHoliday) {
      retryInterval = setInterval(async () => {
        if (!active) {
          if (retryInterval) clearInterval(retryInterval);
          return;
        }
        // Check current state of deals — if we already have real deals, stop
        const cachedStr = localStorage.getItem(`ndq_deals_${holiday.id}`);
        if (cachedStr) {
          try {
            const parsed = JSON.parse(cachedStr);
            if (parsed?.deals?.length > 0 && !parsed.deals[0].isPlaceholder) {
              if (retryInterval) clearInterval(retryInterval);
              return;
            }
          } catch { /* ignore */ }
        }

        retryCount++;
        if (retryCount >= maxRetries) {
          if (retryInterval) clearInterval(retryInterval);
          return;
        }

        try {
          const freshDeals = await fetchRealTimeDeals(holiday.name, holiday.date, holiday.categories, holiday.isFoodDeal, holiday.isRetailDeal);
          const hasRealDeals = freshDeals.length > 0 && !freshDeals[0].isPlaceholder;
          if (hasRealDeals && active) {
            setRealTimeDeals(freshDeals);
            setDealsFetched(true);
            localStorage.setItem(`ndq_deals_${holiday.id}`, JSON.stringify({
              deals: freshDeals,
              date: holiday.date,
              timestamp: Date.now()
            }));
            if (retryInterval) clearInterval(retryInterval);
          }
        } catch (retryErr) {
          console.warn(`Deals retry ${retryCount}/${maxRetries} failed:`, retryErr);
        }
      }, 60_000);
    }

    return () => {
      active = false;
      if (retryInterval) clearInterval(retryInterval);
    };

  }, [holiday.id, holiday.name, holiday.date, holiday.deals]);


  useEffect(() => {
    const isFutureHoliday = getTimeRemaining(holiday.date).total > 0;
    if (!isFutureHoliday) return;

    const timer = setInterval(() => {
      setTimeLeft(getTimeRemaining(holiday.date));
    }, 1000);
    return () => clearInterval(timer);
  }, [holiday.date]);

  const isFuture = timeLeft.total > 0;
  const [y, m, d] = holiday.date.split('-').map(Number);
  const questDate = new Date(y, m - 1, d, 0, 0, 0, 0);
  const activeToday = isToday(questDate);
  const isPast = !activeToday && !isFuture;

  const getFutureWaitMessage = () => {
    const now = new Date();
    const hours = differenceInHours(startOfDay(questDate), now);
    return `This Quest begins in ${hours > 0 ? hours : 'a few'} hours. Check back then to earn XP!`;
  };

  useEffect(() => {
    // Prevent body scroll when detail is open
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollBarWidth > 0) {
      document.body.style.paddingRight = `${scrollBarWidth}px`;
    }

    return () => {
      // Check if there are other detail modals in the DOM
      const modals = Array.from(document.querySelectorAll('[data-holiday-detail-modal]'));
      const otherModals = modals.filter(m => m !== modalRef.current);
      if (otherModals.length === 0) {
        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
      }
    };
  }, []);

  useEffect(() => {
    const fetchFacts = async () => {
      setLoadingAi(true);
      try {
        const facts = await getHolidayFacts(holiday.name);
        setHolidayFacts(facts || '');
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingAi(false);
      }
    };
    fetchFacts();
  }, [holiday.name]);

  useEffect(() => {
    const fetchHistory = async () => {
      setLoadingHistory(true);
      try {
        const history = await getHolidayHistory(holiday.name, holiday.date, holiday.description);
        setHolidayHistory(history);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingHistory(false);
      }
    };
    fetchHistory();
  }, [holiday.name, holiday.date, holiday.description]);

  useEffect(() => {
    const checkReminder = async () => {
      if (!user) return;
      try {
        const reminders = await getUserReminders();
        const active = reminders.filter(r => r.holidayId === holiday.id && r.status === 'active');
        setActiveReminders(active);
      } catch (err) {
        console.error("Error fetching reminders", err);
      }
    };
    checkReminder();
  }, [holiday.id, user, showReminder]);

  useEffect(() => {
    const fetchRewardStatus = async () => {
      if (!user?.uid || !holiday.id) return;
      try {
        const status = await checkRewardStatus(user.uid, holiday.id);
        if (status) {
          setAllianceClaimed(status.allianceClaimed);
          setShareXClaimed(status.shareXClaimed);
          setShareFbClaimed(status.shareFbClaimed);
        }
      } catch (err) {
        console.error("Error checking reward status:", err);
      }
    };
    fetchRewardStatus();
  }, [holiday.id, user?.uid]);

  const handleShare = async (platform: string) => {
    if (platform === 'copy') {
      const baseUrl = window.location.origin;
      const dateStr = holiday.date;
      const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const url = `${baseUrl}/${dateStr}/${slug}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch (clipErr) {
        console.warn('Clipboard write blocked or failed:', clipErr);
      }
      setToast({ message: 'Link copied to clipboard!', type: 'success', duration: 1500 });
      return;
    }

    // Guests can share without signing in, but receive no points
    const text = `Celebrating ${holiday.name} today! check it out on National Day Quest.`;
    const baseUrl = window.location.origin;
    const dateStr = holiday.date;
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `${baseUrl}/${dateStr}/${slug}`;

    let shareUrl = '';
    let actionType: 'share_x' | 'share_facebook' | null = null;
    let isClaimed = false;

    switch (platform) {
      case 'twitter':
        shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
        actionType = 'share_x';
        isClaimed = shareXClaimed;
        break;
      case 'facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
        actionType = 'share_facebook';
        isClaimed = shareFbClaimed;
        break;
      case 'whatsapp':
        shareUrl = `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`;
        break;
    }

    if (shareUrl) {
      window.open(shareUrl, '_blank');
      if (!user) {
        setToast({ message: 'Shared successfully!', type: 'success', duration: 1500 });
        return;
      }
      if (user?.uid && actionType && !isClaimed) {
        if (!activeToday) {
          if (isFuture) {
            setToast({ message: getFutureWaitMessage(), type: 'error', duration: 1500 });
          } else {
            setToast({ message: 'This Quest has concluded. XP rewards are no longer active.', type: 'error', duration: 1500 });
          }
          return;
        }

        const result = await claimHolidayReward(user.uid, holiday.id, holiday.date, actionType);
        if ('status' in result && result.status === 'NOT_ACTIVE') {
          setToast({ message: 'Quest not active yet!', type: 'error', duration: 1500 });
          return;
        }
        if (result.alreadyClaimed) {
          setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
        } else {
          setToast({ message: 'Reward claimed! +25 XP gained.', type: 'success', duration: 1500 });
          if (holiday.name.toLowerCase().includes('hamburger') && holiday.date === '2026-05-28') {
            localStorage.setItem('unlocked_badge_burger_meister', 'true');
            setShowHamburgerCelebration(true);
            triggerConfetti();
          }
        }
        if (actionType === 'share_x') setShareXClaimed(true);
        if (actionType === 'share_facebook') setShareFbClaimed(true);
      } else if (isClaimed) {
        setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
      }
    }
  };

  const handleAllianceClick = async () => {
    if (!user) {
      window.dispatchEvent(new CustomEvent('open_auth_modal'));
      setToast({ message: 'Please sign in to join the alliance!', type: 'error', duration: 3000 });
      return;
    }

    if (allianceClaimed) {
      setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
      return;
    }

    const baseUrl = window.location.origin;
    const dateStr = holiday.date;
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `${baseUrl}/${dateStr}/${slug}`;

    const handleSuccess = async () => {
      if (user.uid) {
        if (!activeToday) {
          if (isFuture) {
            setToast({ message: getFutureWaitMessage(), type: 'error', duration: 1500 });
          } else {
            setToast({ message: 'Alliance formed! (Archived Quest - No XP)', type: 'success', duration: 1500 });
          }
          setAllianceClaimed(true);
          return;
        }

        const result = await claimHolidayReward(user.uid, holiday.id, holiday.date, 'alliance');
        if ('status' in result && result.status === 'NOT_ACTIVE') {
          setToast({ message: 'Quest not active yet!', type: 'error', duration: 1500 });
          return;
        }
        if (result.alreadyClaimed) {
          setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
        } else {
          setToast({ message: 'Alliance formed! +50 XP gained.', type: 'success', duration: 1500 });
          if (holiday.name.toLowerCase().includes('hamburger') && holiday.date === '2026-05-28') {
            localStorage.setItem('unlocked_badge_burger_meister', 'true');
            setShowHamburgerCelebration(true);
            triggerConfetti();
          }
        }
        setAllianceClaimed(true);
      }
    };

    if (navigator.share) {
      try {
        await navigator.share({
          title: holiday.name,
          text: `Join my alliance for ${holiday.name}!`,
          url: url,
        });
        await handleSuccess();
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Error sharing:', err);
          try {
            await navigator.clipboard.writeText(url);
          } catch (clipErr) {
            console.warn('Clipboard write failed:', clipErr);
          }
          await handleSuccess();
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
      } catch (clipErr) {
        console.warn('Clipboard write failed:', clipErr);
      }
      await handleSuccess();
    }
  };

  const handlePublicShare = (platform: string) => {
    const text = `Celebrating ${holiday.name} today! check it out on National Day Quest.`;
    const baseUrl = window.location.origin;
    const dateStr = holiday.date;
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `${baseUrl}/${dateStr}/${slug}`;

    let shareUrl = '';
    switch (platform) {
      case 'twitter':
        shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
        break;
      case 'facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
        break;
      case 'pinterest':
        shareUrl = `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(url)}&description=${encodeURIComponent(text)}`;
        break;
      case 'linkedin':
        shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
        break;
    }

    if (shareUrl) {
      window.open(shareUrl, '_blank', 'noopener,noreferrer');
      setToast({ message: 'Opening share window...', type: 'success', duration: 1500 });
    }
  };

  const handleCopyLink = async () => {
    const baseUrl = window.location.origin;
    const dateStr = holiday.date;
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `${baseUrl}/${dateStr}/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setToast({ message: 'Page link copied to clipboard!', type: 'success', duration: 1500 });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      console.error('Failed to copy page link:', err);
    }
  };

  const handleCopyDescription = async () => {
    const cleanDescription = holiday.description.replace(/Tap details to learn more!/gi, '').trim();
    try {
      await navigator.clipboard.writeText(cleanDescription);
      setCopiedDescription(true);
      setToast({ message: 'Description copied!', type: 'success', duration: 1500 });
      setTimeout(() => setCopiedDescription(false), 2000);
    } catch (err) {
      console.error('Failed to copy description:', err);
    }
  };

  const handleCopyHistory = async () => {
    if (!holidayHistory) return;
    try {
      await navigator.clipboard.writeText(holidayHistory);
      setCopiedHistory(true);
      setToast({ message: 'History copied!', type: 'success', duration: 1500 });
      setTimeout(() => setCopiedHistory(false), 2000);
    } catch (err) {
      console.error('Failed to copy history:', err);
    }
  };

  const renderPlaceholder = () => (
    <div className="flex-grow overflow-y-auto pt-4 px-6 md:px-10 pb-10 space-y-6 animate-pulse w-full flex flex-col">
      {/* Title & Description Skeleton */}
      <div className="space-y-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-5 bg-slate-200 rounded-full w-24" />
          <div className="h-4 bg-slate-200 rounded-full w-16" />
        </div>
        <div className="h-8 bg-slate-200 rounded-xl w-2/3" />
        <div className="space-y-2">
          <div className="h-4 bg-slate-200 rounded-lg w-full" />
          <div className="h-4 bg-slate-200 rounded-lg w-5/6" />
        </div>
      </div>

      {/* Historical Archive Skeleton */}
      <div className="bg-slate-50 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 h-[150px] flex flex-col justify-between shrink-0">
        <div className="h-4 bg-slate-200 rounded w-1/3" />
        <div className="space-y-2">
          <div className="h-3 bg-slate-200 rounded w-full" />
          <div className="h-3 bg-slate-200 rounded w-5/6" />
          <div className="h-3 bg-slate-200 rounded w-4/5" />
        </div>
      </div>

      {/* Buttons Row Skeleton */}
      <div className="flex flex-wrap gap-3 py-2 shrink-0">
        <div className="h-12 w-32 bg-slate-100 rounded-2xl" />
        <div className="h-12 w-36 bg-slate-100 rounded-2xl" />
        <div className="h-12 w-40 bg-slate-100 rounded-2xl" />
      </div>

      {/* Deals Skeleton */}
      <div className="space-y-4 shrink-0">
        <div className="h-5 bg-slate-200 rounded w-1/4" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-36 bg-slate-100/50 rounded-2xl border border-slate-100/50" />
          <div className="h-36 bg-slate-100/50 rounded-2xl border border-slate-100/50" />
        </div>
      </div>
    </div>
  );

  const modalVariants = {
    hidden: isMobile
      ? { y: "100%", opacity: 1, scale: 1 }
      : { y: 30, opacity: 0, scale: 0.95 },
    visible: {
      y: 0,
      opacity: 1,
      scale: 1,
      transition: {
        type: "spring" as const,
        damping: 30,
        stiffness: 300,
        mass: 0.8
      }
    },
    exit: isMobile
      ? { 
          y: "100%", 
          opacity: 1, 
          scale: 1, 
          transition: { duration: 0.25, ease: [0.32, 0.94, 0.6, 1] as const } 
        }
      : { 
          y: 30, 
          opacity: 0, 
          scale: 0.95, 
          transition: { duration: 0.2, ease: "easeIn" as const } 
        }
  };

  return (
    <motion.div
      ref={modalRef}
      data-holiday-detail-modal="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: "easeInOut" }}
      className="fixed inset-0 z-[100] flex items-end justify-center md:items-center p-0 md:p-4 lg:p-8 bg-slate-950/75 md:backdrop-blur-sm"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
            duration={toast.duration}
          />
        )}
      </AnimatePresence>
      <motion.div
        variants={modalVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onAnimationComplete={() => {
          setAnimationComplete(true);
        }}
        drag={isMobile ? "y" : false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.85 }}
        onDragEnd={(event, info) => {
          if (info.offset.y > 140) {
            onClose();
          }
        }}
        style={{
          transform: isMobile ? "translateY(100%)" : "translateY(30px) scale(0.95)",
          opacity: isMobile ? 1 : 0
        }}
        className="bg-white w-full max-w-5xl h-[92vh] md:h-[85vh] rounded-t-[2.5rem] md:rounded-[3rem] shadow-2xl relative overflow-hidden flex flex-col"
      >
        {/* Close Button - Inset by 20px (top-5 right-5) relative to the modal container, fully clickable, circle styling */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2.5 bg-black/20 hover:bg-black/35 text-white rounded-full transition-all backdrop-blur-md z-50 group flex items-center justify-center w-10 h-10 cursor-pointer shadow-md hover:scale-105 active:scale-95"
          aria-label="Close Holiday Details Modal"
        >
          <X className="w-5 h-5 transition-transform group-hover:rotate-90 duration-200" />
        </button>

        {/* Minimalist Compact Header - Safe Area Height (h-16 md:h-20) */}
        <div className="h-16 md:h-20 relative shrink-0 overflow-hidden bg-[var(--primary-theme)] flex flex-col justify-center">
          {isMobile && (
            <div className="w-12 h-1 bg-white/40 rounded-full mx-auto mt-2 relative z-50 pointer-events-none" />
          )}
          {/* Subtle Grid Pattern */}
          <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '24px 24px' }} />
        </div>

        {!animationComplete ? (
          renderPlaceholder()
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="flex-grow overflow-y-auto pt-4 px-6 md:px-10 pb-10 flex flex-col"
          >
            <div className="flex flex-col lg:flex-row gap-6 lg:gap-10">
              {/* Content Column */}
              <div className="flex-grow space-y-6">
              {(() => {
                const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                const localData = (holidayContent as any)[slug] || {};
                const hasGeneratedImage = localData.hasImage === true;

                let imgSrc: string | null = null;
                let imgAlt = `${holiday.name} Celebration`;

                if (customImageUrl) {
                  imgSrc = customImageUrl;
                  imgAlt = `${holiday.name} Custom Celebration`;
                } else if (hasGeneratedImage) {
                  const imgFilename = slug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : slug;
                  const fmt = localData.imageFormat === 'webp' ? 'webp' : 'jpg';
                  imgSrc = `/holiday-images/${imgFilename}.${fmt}`;
                } else if (holiday.name.toLowerCase().includes('hamburger')) {
                  imgSrc = "/hamburger-day-og.jpg";
                } else if (holiday.name.toLowerCase().includes('brisket')) {
                  imgSrc = "/brisket-day-og.jpg";
                } else if (holiday.name.toLowerCase().includes('amnesty')) {
                  imgSrc = "/amnesty-day-og.jpg";
                }

                return (
                  <>
                    {imgSrc ? (
                      <div className="w-full my-2 relative group overflow-hidden rounded-[2.5rem] border border-slate-100 shadow-md h-[260px] md:h-[380px]">
                        <img
                          src={imgSrc}
                          alt={imgAlt}
                          className="absolute inset-0 w-full h-full object-cover hover:scale-[1.01] transition-transform duration-500"
                          style={{
                            objectPosition: isRepositioning ? `50% ${tempYPosition}%` : (customImagePosition || '50% 50%')
                          }}
                        />
                        {/* CSS Text Overlay: Centered uppercase display title directly on top of original image */}
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center select-none pointer-events-none z-10">
                          <h1 className="!text-white font-bebas text-3xl md:text-5xl lg:text-6xl uppercase tracking-widest leading-none text-shadow-outline max-w-3xl">
                            {holiday.name}
                          </h1>
                        </div>
                        {/* Admin controls overlay */}
                        {isAdmin && !isRepositioning && (
                          <>
                            <button
                              onClick={() => setShowEditDropdown(!showEditDropdown)}
                              className="absolute bottom-4 right-4 z-20 flex items-center gap-2 px-3 py-2 bg-white/90 hover:bg-white text-slate-800 rounded-full text-[10px] font-black uppercase tracking-wider shadow-lg border border-slate-200/50 backdrop-blur-md transition-all cursor-pointer hover:scale-105 active:scale-95"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Edit photo</span>
                            </button>

                            {/* Dropdown Menu */}
                            {showEditDropdown && (
                              <div
                                ref={dropdownRef}
                                className="absolute bottom-14 right-4 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200/50 py-1.5 min-w-[160px] z-30 transition-all origin-bottom-right duration-200"
                              >
                                <button
                                  onClick={() => {
                                    setShowEditDropdown(false);
                                    fileInputRef.current?.click();
                                  }}
                                  className="w-full px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-2.5 cursor-pointer border-none bg-transparent"
                                >
                                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Upload photo</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setShowEditDropdown(false);
                                    setIsRepositioning(true);
                                  }}
                                  className="w-full px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-2.5 cursor-pointer border-none bg-transparent"
                                >
                                  <Move className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Reposition photo</span>
                                </button>
                                {customImageUrl && (
                                  <button
                                    onClick={() => {
                                      setShowEditDropdown(false);
                                      handleImageRemove();
                                    }}
                                    className="w-full px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors flex items-center gap-2.5 cursor-pointer border-t border-slate-100/50 border-none bg-transparent"
                                  >
                                    <Trash className="w-3.5 h-3.5 text-rose-500" />
                                    <span>Remove photo</span>
                                  </button>
                                )}
                              </div>
                            )}

                            <input
                              type="file"
                              ref={fileInputRef}
                              onChange={handleImageUpload}
                              accept="image/*"
                              className="hidden"
                            />
                          </>
                        )}

                        {/* Repositioning Control Overlay */}
                        {isRepositioning && (
                          <div className="absolute inset-x-0 bottom-0 bg-slate-950/85 backdrop-blur-md p-4 flex flex-col gap-2 rounded-b-[2.5rem] z-20 transition-all border-t border-white/10">
                            <div className="flex justify-between items-center text-white text-[10px] font-black uppercase tracking-wider">
                              <span>Adjust Position (Vertical)</span>
                              <span className="font-mono text-amber-400">{tempYPosition}%</span>
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={tempYPosition}
                              onChange={(e) => setTempYPosition(parseInt(e.target.value, 10))}
                              className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                            <div className="flex gap-2 mt-2">
                              <button
                                onClick={handleSavePosition}
                                disabled={savingPosition}
                                className="flex-grow py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer border-none font-bold"
                              >
                                {savingPosition ? 'Saving...' : 'Save'}
                              </button>
                              <button
                                onClick={() => {
                                  setIsRepositioning(false);
                                  // Reset temp to saved
                                  const yPart = customImagePosition.split(' ')[1] || '50%';
                                  const yVal = parseInt(yPart.replace('%', ''), 10);
                                  setTempYPosition(isNaN(yVal) ? 50 : yVal);
                                }}
                                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer border-none font-bold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Uploading progress spinner */}
                        {uploadingImage && (
                          <div className="absolute inset-0 bg-black/45 backdrop-blur-sm flex flex-col items-center justify-center text-white text-xs font-semibold z-20 rounded-[2.5rem]">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-white border-t-transparent mb-2" />
                            <span>Uploading...</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      isAdmin && (
                        <div className="w-full my-2 relative">
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="w-full rounded-[2rem] border-2 border-dashed border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors relative overflow-hidden"
                          >
                            <button
                              onClick={() => fileInputRef.current?.click()}
                              className="w-full py-12 flex flex-col items-center justify-center gap-3 text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer border-none bg-transparent"
                            >
                              <div className="p-3 bg-white rounded-full shadow-sm border border-slate-100">
                                <Camera className="w-6 h-6 text-slate-500" />
                              </div>
                              <span className="text-xs font-black uppercase tracking-wider">Add Holiday Photo</span>
                            </button>
                          </motion.div>
                          <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleImageUpload}
                            accept="image/*"
                            className="hidden"
                          />
                          {uploadingImage && (
                            <div className="absolute inset-0 bg-black/45 backdrop-blur-sm flex flex-col items-center justify-center text-white text-xs font-semibold z-20 rounded-[2rem]">
                              <div className="animate-spin rounded-full h-8 w-8 border-2 border-white border-t-transparent mb-2" />
                              <span>Uploading...</span>
                            </div>
                          )}
                        </div>
                      )
                    )}

                    {/* Metadata & Description */}
                    <div className="mb-2">
                      <div className="flex items-center gap-3 mb-1.5">
                        <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-[9px] font-black uppercase tracking-widest leading-none border border-indigo-100">
                          {holiday.category}
                        </span>
                        <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-widest">{formatToMMDDYYYY(holiday.date)}</span>
                      </div>
                      
                      {/* Name section: Only renders below in black if there is no top image to overlay onto */}
                      {!imgSrc && (
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 leading-tight uppercase tracking-tight mb-2">
                          {holiday.name}
                        </h1>
                      )}

                      <div className="flex items-start justify-between gap-4 mt-3">
                        <p className="text-slate-700 leading-relaxed font-bold text-base md:text-lg flex-grow">
                          {holiday.description.replace(/Tap details to learn more!/gi, '').trim()}
                        </p>
                        {(!user || user.uid.startsWith('guest_')) ? (
                          <button
                            onClick={handleCopyLink}
                            className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-all shrink-0 mt-1 cursor-pointer animate-none hover:scale-105 active:scale-95"
                            title="Copy page link"
                          >
                            {copiedLink ? (
                              <Check className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <LinkIcon className="w-4 h-4" />
                            )}
                          </button>
                        ) : (
                          <button
                            onClick={handleCopyDescription}
                            className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-all shrink-0 mt-1 cursor-pointer animate-none hover:scale-105 active:scale-95"
                            title="Copy description text"
                          >
                            {copiedDescription ? (
                              <Check className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}


                  {/* Scholarly Historical Archive Section (Lore) */}
                  <div className="bg-slate-50 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-1 h-5 bg-slate-900 rounded-full" />
                    <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Statistical & Historical Archive</h2>
                  </div>
                  {holidayHistory && !loadingHistory && (
                    <button
                      onClick={handleCopyHistory}
                      className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 hover:text-slate-700 transition-all cursor-pointer animate-none hover:scale-105 active:scale-95"
                      title="Copy historical archive text"
                    >
                      {copiedHistory ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>

                <div className={`prose prose-slate max-w-none transition-all duration-500 overflow-hidden relative ${!isHistoryExpanded ? 'max-h-[120px]' : 'max-h-[2000px]'}`}>
                  {loadingHistory ? (
                    <div className="space-y-4 animate-pulse">
                      <div className="h-4 bg-slate-200 rounded w-full" />
                      <div className="h-4 bg-slate-200 rounded w-5/6" />
                      <div className="h-4 bg-slate-200 rounded w-full" />
                    </div>
                  ) : holidayHistory ? (
                    <div className="text-slate-800 font-medium text-sm md:text-base leading-relaxed">
                      <Markdown components={{
                        h2: ({ node, ...props }) => <h2 className="text-base font-black text-slate-900 uppercase tracking-tight mt-6 mb-3 pb-1 border-b border-slate-200" {...props} />,
                        p: ({ node, ...props }) => <p className="mb-4 last:mb-0" {...props} />
                      }}>
                        {holidayHistory}
                      </Markdown>
                    </div>
                  ) : (
                    <p className="text-slate-400 italic text-sm">Archival data is being compiled for this day...</p>
                  )}

                  {!isHistoryExpanded && holidayHistory && (
                    <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-slate-50 to-transparent pointer-events-none" />
                  )}
                </div>

                {holidayHistory && !loadingHistory && (
                  <button
                    onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
                    className="mt-2 text-[10px] font-black text-indigo-600 uppercase tracking-widest hover:text-indigo-700 flex items-center gap-1.5 transition-colors"
                  >
                    {isHistoryExpanded ? 'Collapse History ▴' : 'Read Full History ⌵'}
                  </button>
                )}
              </div>

              {/* Action Button Row */}
              <div className="flex flex-wrap items-center gap-3 py-2">
                {user ? (() => {
                  const activeCount = activeReminders.length;
                  const allComplete = activeCount >= 3;

                  if (allComplete) {
                    return (
                      <MagneticButton
                        onClick={() => setShowReminder(true)}
                        className="h-12 px-6 flex items-center justify-center gap-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-[0.98] relative group overflow-hidden bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-500 text-white border-none shadow-lg shadow-emerald-500/20"
                      >
                        <Trophy className="w-4 h-4 animate-bounce" />
                        <span>Quest Completed 🏆</span>
                      </MagneticButton>
                    );
                  } else if (activeCount > 0) {
                    return (
                      <div className="flex flex-col gap-1 items-start">
                        <MagneticButton
                          onClick={() => setShowReminder(true)}
                          className="h-12 px-6 flex items-center justify-center gap-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-[0.98] relative group overflow-hidden bg-emerald-50 text-emerald-600 border border-emerald-100"
                        >
                          <BellCheck className="w-4 h-4" />
                          <span>Alert Active ({activeCount}/3)</span>
                        </MagneticButton>
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider pl-1">
                          Complete all 3 alert types for maximum XP!
                        </span>
                      </div>
                    );
                  } else {
                    return (
                      <MagneticButton
                        onClick={() => setShowReminder(true)}
                        className="h-12 px-6 flex items-center justify-center gap-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-[0.98] relative group overflow-hidden bg-slate-900 text-white hover:bg-slate-800 shadow-lg shadow-slate-900/10"
                      >
                        <BellRing className="w-4 h-4" />
                        <span>Set Reminder</span>
                        <div className="absolute -top-1 -left-1 bg-white text-slate-900 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                          +10 XP/option
                        </div>
                      </MagneticButton>
                    );
                  }
                })() : (
                  <MagneticButton
                    onClick={() => setShowReminder(true)}
                    className="h-12 px-6 flex items-center justify-center gap-2.5 rounded-2xl bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest relative group overflow-hidden"
                  >
                    <BellRing className="w-4 h-4" />
                    <span>Set Reminder</span>
                    <div className="absolute -top-1 -left-1 bg-white text-slate-900 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                      +10 XP/option
                    </div>
                  </MagneticButton>
                )}

                <MagneticButton
                  onClick={() => {
                    if (isFuture) {
                      setToast({ message: getFutureWaitMessage(), type: 'error', duration: 1500 });
                    } else if (isPast) {
                      setToast({ message: 'This Quest has concluded. XP rewards are no longer active.', type: 'error', duration: 1500 });
                    } else {
                      setShowShareModal(true);
                    }
                  }}
                  disabled={isPast || isFuture}
                  className={`h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2.5 transition-all active:scale-95 relative group overflow-hidden ${(shareXClaimed && shareFbClaimed)
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : (isPast || isFuture)
                      ? 'bg-slate-100 text-slate-400 border-2 border-transparent cursor-not-allowed'
                      : 'bg-white border-2 border-slate-100 text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  <Share2 className="w-4 h-4" />
                  <span>
                    {(shareXClaimed && shareFbClaimed)
                      ? 'Reward Claimed'
                      : isFuture
                        ? 'Upcoming Quest'
                        : isPast
                          ? 'Quest Archived'
                          : 'Social Share'}
                  </span>
                  {!(shareXClaimed && shareFbClaimed) && activeToday && (
                    <div className="absolute -top-1 -left-1 bg-white text-slate-900 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                      +25
                    </div>
                  )}
                </MagneticButton>

                <MagneticButton
                  onClick={handleAllianceClick}
                  disabled={allianceClaimed || isPast || isFuture}
                  className={`h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] relative group overflow-hidden ${allianceClaimed
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : (isPast || isFuture)
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-[var(--primary-theme)] text-white hover:brightness-110 shadow-lg shadow-[var(--primary-theme)]/20'
                    }`}
                >
                  <Handshake className="w-5 h-5 flex-shrink-0" />
                  <span>
                    {allianceClaimed
                      ? 'Alliance Active'
                      : isFuture
                        ? 'Upcoming Quest'
                        : isPast
                          ? 'Archived Quest'
                          : 'Form an Alliance'}
                  </span>
                  {!allianceClaimed && activeToday && (
                    <div className="absolute -top-1 -left-1 bg-white text-[var(--primary-theme)] px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                      +50
                    </div>
                  )}
                </MagneticButton>

                {/* Vertical Divider */}
                <div className="hidden sm:block w-[1px] bg-slate-200 mx-1" style={{ height: '32px', alignSelf: 'center' }} />

                {/* Public Share Buttons (No limits, no rewards) */}
                <div className="flex items-center gap-3 px-4 py-2 bg-slate-50 border border-slate-100 rounded-2xl select-none">
                  <span className="text-slate-800 font-extrabold text-[10px] uppercase tracking-wider mr-1">Share</span>
                  <button
                    onClick={() => handlePublicShare('twitter')}
                    className="p-1 hover:bg-slate-200/85 rounded-lg transition-all hover:scale-110 active:scale-95 cursor-pointer flex items-center justify-center border-none bg-transparent"
                    title="Share on Twitter"
                  >
                    <TwitterIcon />
                  </button>
                  <button
                    onClick={() => handlePublicShare('facebook')}
                    className="p-1 hover:bg-slate-200/85 rounded-lg transition-all hover:scale-110 active:scale-95 cursor-pointer flex items-center justify-center border-none bg-transparent"
                    title="Share on Facebook"
                  >
                    <FacebookIcon />
                  </button>
                  <button
                    onClick={() => handlePublicShare('pinterest')}
                    className="p-1 hover:bg-slate-200/85 rounded-lg transition-all hover:scale-110 active:scale-95 cursor-pointer flex items-center justify-center border-none bg-transparent"
                    title="Pin on Pinterest"
                  >
                    <PinterestIcon />
                  </button>
                  <button
                    onClick={() => handlePublicShare('linkedin')}
                    className="p-1 hover:bg-slate-200/85 rounded-lg transition-all hover:scale-110 active:scale-95 cursor-pointer flex items-center justify-center border-none bg-transparent"
                    title="Share on LinkedIn"
                  >
                    <LinkedinIcon />
                  </button>
                </div>
              </div>

              {/* Real-time Deals Container */}
              <div className="pt-2">
                {isFuture ? (
                  <div className="bg-slate-900 rounded-[2.5rem] p-8 md:p-10 text-center relative overflow-hidden group">
                    <div className="absolute inset-0 opacity-[0.02] font-mono text-[8rem] font-black pointer-events-none select-none whitespace-nowrap overflow-hidden flex items-center">
                      {Array(10).fill('UNLOCKING ').join('')}
                    </div>

                    <div className="relative z-10 space-y-4">
                      <div className="space-y-1">
                        <h3 className="text-indigo-400 font-black text-[10px] uppercase tracking-[0.4em]">Upcoming Quest</h3>
                        <h4 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">{holiday.name}</h4>
                      </div>

                      <div className="py-6 border-y border-white/10">
                        <p className="text-white/40 font-black text-[8px] uppercase tracking-[0.3em] mb-2">Deals Unlock In</p>
                        <motion.div
                          className="font-mono text-4xl md:text-6xl font-black text-white tabular-nums tracking-tighter flex items-center justify-center"
                        >
                          <span>{timeLeft.hh}</span>
                          <span className="mx-1 text-indigo-500/50">:</span>
                          <span>{timeLeft.mm}</span>
                          <span className="mx-1 text-indigo-500/50">:</span>
                          <span>{timeLeft.ss}</span>
                        </motion.div>
                      </div>

                      {activeReminders.length === 0 && user && (
                        <button
                          onClick={() => setShowReminder(true)}
                          className="px-8 h-12 bg-[var(--primary-theme)] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all hover:brightness-110 active:scale-[0.98] flex items-center justify-center gap-2 mx-auto"
                        >
                          <BellRing className="w-4 h-4" />
                          <span>Set Launch Reminder</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-amber-500" />
                        <h3 className="font-black text-lg text-slate-900 tracking-tight uppercase">Real-time Quest Deals</h3>
                      </div>
                    </div>

                    <p className="text-[9px] md:text-[10px] text-slate-400 font-bold mb-4 italic leading-relaxed">
                      Disclaimer: Deals, products, and promo codes are AI-generated or curated from public sources. Some links in this section are affiliate links, meaning we may earn a commission if you make a purchase at no extra cost to you. National Day Quest is not responsible for expired offers, incorrect promo codes, or pricing errors. Please verify all offers directly with the merchant before use.
                    </p>                    {fetchingDeals ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {[1, 2, 3, 4].map(i => (
                          <div key={i} className="p-6 rounded-[2rem] bg-slate-50 border-2 border-slate-100/50 animate-pulse flex flex-col justify-between h-36">
                            <div>
                              <div className="flex justify-between items-start mb-3">
                                <div className="h-3 bg-slate-200 rounded-full w-24" />
                                <div className="h-4 bg-slate-200 rounded-full w-16" />
                              </div>
                              <div className="space-y-2">
                                <div className="h-3 bg-slate-200 rounded-full w-full" />
                                <div className="h-3 bg-slate-200 rounded-full w-5/6" />
                              </div>
                            </div>
                            <div className="h-9 bg-slate-200 rounded-xl w-full mt-4" />
                          </div>
                        ))}
                      </div>
                    ) : realTimeDeals.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {realTimeDeals.map((deal, idx) => {
                          const link = deal.link || `https://www.google.com/search?q=${encodeURIComponent(deal.store + ' ' + (deal.offer || '') + ' deals')}`;
                          return (
                            <motion.div
                              key={idx}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              whileHover={!deal.isPlaceholder ? { y: -5, scale: 1.02 } : undefined}
                              onMouseMove={(e) => {
                                if (deal.isPlaceholder) return;
                                const rect = e.currentTarget.getBoundingClientRect();
                                const x = e.clientX - rect.left;
                                const y = e.clientY - rect.top;
                                e.currentTarget.style.setProperty('--mouse-x', `${x}px`);
                                e.currentTarget.style.setProperty('--mouse-y', `${y}px`);
                              }}
                              className={`p-5 rounded-2xl border transition-all relative overflow-hidden flex flex-col justify-between ${
                                deal.isPlaceholder
                                  ? 'bg-slate-950/40 border-slate-800/80 shadow-none col-span-full'
                                  : 'bg-gradient-to-br from-slate-900 to-slate-800 border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.1)] hover:shadow-[0_0_25px_rgba(245,158,11,0.3)] group'
                              }`}
                            >
                              {/* Card Glare Effect */}
                              {!deal.isPlaceholder && (
                                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none z-0"
                                     style={{
                                       background: 'radial-gradient(600px circle at var(--mouse-x) var(--mouse-y), rgba(255,255,255,0.06), transparent 40%)'
                                     }} />
                              )}

                              <div className="relative z-10">
                                <div className="flex justify-between items-start mb-2">
                                  <span className={`font-black uppercase text-[10px] tracking-widest drop-shadow-md flex flex-wrap items-center gap-1 ${deal.isPlaceholder ? 'text-slate-400' : 'text-white'}`}>
                                    <span>{deal.store}</span>
                                    {((deal.store || '').toLowerCase().includes('amazon') || (link || '').toLowerCase().includes('amazon')) && (
                                      <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-[2px] rounded text-[7px] tracking-[0.15em] font-black leading-none">
                                        AFFILIATE LINK
                                      </span>
                                    )}
                                  </span>
                                  {deal.expiration && !(
                                    ((deal.store || '').toLowerCase().includes('amazon') || (link || '').toLowerCase().includes('amazon')) &&
                                    deal.expiration.toLowerCase().trim() === 'today only'
                                  ) && (
                                    <span className={`text-[8px] font-black px-2 py-0.5 rounded-full uppercase shadow-sm ${deal.isPlaceholder ? 'text-slate-300 bg-slate-800' : 'text-amber-900 bg-gradient-to-r from-amber-400 to-amber-500'}`}>
                                      {deal.expiration}
                                    </span>
                                  )}
                                </div>
                                <p className={`font-bold text-xs sm:text-sm leading-snug ${deal.isPlaceholder ? 'text-slate-400 mb-0' : 'text-slate-300 group-hover:text-white transition-colors mb-5'}`}>
                                  {deal.offer}
                                </p>
                              </div>
                              {!deal.isPlaceholder && (
                                <div className="flex items-center gap-2 mt-auto relative z-10">
                                  <MagneticButton
                                    onClick={() => {
                                      triggerConfetti();
                                      setToast({ message: 'Loot claimed successfully!', type: 'success', duration: 1500 });
                                      if (deal.code === 'BURGERQUEST') {
                                        localStorage.setItem('unlocked_badge_burger_meister', 'true');
                                        setShowHamburgerCelebration(true);
                                        setTimeout(() => {
                                          onClose();
                                          navigate('/profile');
                                        }, 2500);
                                      } else {
                                        window.open(link, '_blank', 'noopener,noreferrer');
                                      }
                                    }}
                                    className="flex-grow py-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white rounded-xl text-[10px] font-black uppercase text-center tracking-widest shadow-[0_0_15px_rgba(124,58,237,0.4)] hover:shadow-[0_0_20px_rgba(124,58,237,0.6)] transition-all cursor-pointer"
                                  >
                                    Claim Loot
                                  </MagneticButton>
                                  {deal.code && deal.code !== "No code needed" && (
                                    <MagneticButton
                                      onClick={() => {
                                        navigator.clipboard.writeText(deal.code);
                                        setToast({ message: `Code "${deal.code}" copied!`, type: 'success', duration: 1500 });
                                        if (deal.code === 'BURGERQUEST') {
                                          localStorage.setItem('unlocked_badge_burger_meister', 'true');
                                          setShowHamburgerCelebration(true);
                                          triggerConfetti();
                                          setTimeout(() => {
                                            onClose();
                                            navigate('/profile');
                                          }, 2500);
                                        }
                                      }}
                                      className="px-4 py-3 bg-slate-950/80 border border-slate-700 hover:border-amber-400 text-amber-400 rounded-xl text-[10px] font-mono font-black transition-all flex items-center gap-1.5 active:scale-95 shadow-inner group"
                                      title="Click to copy code"
                                    >
                                      {deal.code}
                                      <Zap className="w-3 h-3 text-slate-400 group-hover:text-amber-500 transition-colors" />
                                    </MagneticButton>
                                  )}
                                </div>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                        <p className="text-slate-700 font-black text-xs uppercase mb-1">Quest Specials Staged</p>
                        <p className="text-slate-400 font-bold text-[9px]">No specific deals active for this celebration right now. Check back shortly!</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
      </motion.div>

      {/* Itinerary Integration */}
      <AnimatePresence>
        {showItinerary && (
          <CelebrationItinerary
            eventName={holiday.name}
            onClose={() => setShowItinerary(false)}
          />
        )}
      </AnimatePresence>

      {/* Share Modal Integration */}
      <AnimatePresence>
        {showReminder && (
          <ReminderModal
            holiday={holiday}
            onClose={() => setShowReminder(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showShareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{ transform: "scale(0.95)", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-white p-10 lg:p-12 rounded-[3.5rem] shadow-2xl w-full max-w-sm relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-[var(--primary-theme)]" />
              <button
                onClick={() => setShowShareModal(false)}
                className="absolute top-8 right-8 p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
                aria-label="Close Share Modal"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-yellow-400/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Share2 className="w-8 h-8 text-yellow-500" />
                </div>
                <h3 className="text-2xl font-black text-slate-900 uppercase">Spread the Joy</h3>
                <p className="text-xs text-slate-400 font-bold uppercase mt-1 tracking-widest">
                  {!activeToday
                    ? 'Archived Quest'
                    : !user
                      ? 'Sign in to earn +25 XP per share'
                      : (shareXClaimed && shareFbClaimed)
                        ? 'Rewards Processed'
                        : 'Gain +25 XP per platform'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => handleShare('twitter')}
                  disabled={shareXClaimed}
                  className={`flex flex-col items-center gap-3 p-5 rounded-[2rem] border-2 transition-all group ${shareXClaimed ? 'bg-emerald-50 border-emerald-100 opacity-60' : 'bg-slate-50 border-transparent hover:border-slate-900'
                    }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-lg transition-transform ${shareXClaimed ? 'bg-emerald-500' : 'bg-slate-900 group-hover:scale-110'}`}>
                    {shareXClaimed ? '✓' : 'X'}
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Twitter (X)</span>
                  {shareXClaimed && <span className="text-[8px] font-black text-emerald-600 uppercase">Claimed</span>}
                </button>
                <button
                  onClick={() => handleShare('facebook')}
                  disabled={shareFbClaimed}
                  className={`flex flex-col items-center gap-3 p-5 rounded-[2rem] border-2 transition-all group ${shareFbClaimed ? 'bg-emerald-50 border-emerald-100 opacity-60' : 'bg-slate-50 border-transparent hover:border-[#1877F2]'
                    }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-lg transition-transform ${shareFbClaimed ? 'bg-emerald-500' : 'bg-[#1877F2] group-hover:scale-110'}`}>
                    {shareFbClaimed ? '✓' : 'f'}
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Facebook</span>
                  {shareFbClaimed && <span className="text-[8px] font-black text-emerald-600 uppercase">Claimed</span>}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* National Hamburger Day Celebration Modal */}
      <AnimatePresence>
        {showHamburgerCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeInOut" }}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-md cursor-pointer"
            onClick={() => setShowHamburgerCelebration(false)}
          >
            <motion.div
              initial={{ scale: 0.3, rotate: -15, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0.5, rotate: 10, opacity: 0 }}
              transition={{ type: "spring", damping: 15, stiffness: 120 }}
              className="relative bg-gradient-to-br from-amber-600 via-red-600 to-yellow-600 p-8 md:p-12 rounded-[3.5rem] shadow-[0_0_80px_rgba(245,158,11,0.5)] border-8 border-white text-white text-center cursor-default max-w-md w-full mx-4 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Hamburger Background Watermark */}
              <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none select-none z-0">
                <span className="text-[15rem] leading-none transform -rotate-12 select-none">🍔</span>
              </div>

              {/* Floating Background Hamburgers */}
              {[...Array(6)].map((_, i) => (
                <motion.div
                  key={i}
                  className="absolute text-3xl pointer-events-none select-none opacity-20"
                  initial={{ 
                    x: Math.random() * 300 - 150, 
                    y: Math.random() * 400 - 200,
                    rotate: Math.random() * 360,
                    scale: Math.random() * 0.5 + 0.5
                  }}
                  animate={{ 
                    y: [null, Math.random() * 100 - 50, Math.random() * 200 - 100],
                    rotate: [null, Math.random() * 180, Math.random() * 360]
                  }}
                  transition={{ 
                    duration: 10 + Math.random() * 10, 
                    repeat: Infinity, 
                    ease: "easeInOut" 
                  }}
                >
                  🍔
                </motion.div>
              ))}

              {/* Celebration Content */}
              <div className="relative z-10 space-y-6">
                <div className="flex justify-center">
                  <div className="relative bg-white/20 p-6 rounded-full backdrop-blur-sm border border-white/30 animate-bounce">
                    <span className="text-6xl">🍔</span>
                    <Sparkles className="w-8 h-8 text-yellow-300 absolute -top-2 -right-2 animate-pulse" />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tight leading-none">
                    Hamburger Day!
                  </h2>
                  <p className="text-sm font-bold uppercase tracking-[0.2em] text-yellow-200">
                    Special Quest Completed
                  </p>
                </div>

                <div className="bg-white/10 rounded-3xl p-4 border border-white/15">
                  <div className="text-3xl font-black text-yellow-300">
                    +100 XP
                  </div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-white/80 mt-1">
                    Ultimate Hamburger Feast
                  </p>
                </div>

                <p className="text-xs font-bold leading-relaxed text-white/95 max-w-xs mx-auto">
                  You've successfully claimed the National Hamburger Day Quest deals and verified your burger affinity!
                </p>

                <div className="flex justify-center gap-3">
                  <button
                    onClick={() => {
                      setShowHamburgerCelebration(false);
                      triggerConfetti();
                    }}
                    className="w-full py-4 bg-white text-red-650 hover:bg-slate-50 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer border-none"
                  >
                    Delicious! 🍔
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
