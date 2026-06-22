import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { SplashScreen } from '@capacitor/splash-screen';
import { Capacitor } from '@capacitor/core';
import { AuthProvider } from './context/AuthContext';
import { SearchProvider } from './context/SearchContext';
import { Layout } from './components/Layout';
import { ThemeToggle } from './components/ThemeToggle';
import { IOSInstallBanner } from './components/IOSInstallBanner';
const CalendarView = lazy(() => import('./components/Calendar').then(module => ({ default: module.CalendarView })));

import ScrollToTop from './components/ScrollToTop';
import { motion, AnimatePresence } from 'motion/react';

const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(module => ({ default: module.AdminDashboard })));
const ProfileDashboard = lazy(() => import('./components/Profile').then(module => ({ default: module.ProfileDashboard })));
const PrivacyPolicy = lazy(() => import('./components/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./components/TermsOfService'));
const AboutUs = lazy(() => import('./components/AboutUs'));
const ContactUs = lazy(() => import('./components/ContactUs'));
const NotFound = lazy(() => import('./components/NotFound'));
const Chatbot = lazy(() => import('./components/Chatbot').then(module => ({ default: module.Chatbot })));
const CelebrationPage = lazy(() => import('./components/CelebrationPage'));

export default function App() {
  const [showSplash, setShowSplash] = React.useState(Capacitor.isNativePlatform());

  React.useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    // Hide the native OS splash screen immediately so our full-screen overlay takes over
    SplashScreen.hide().catch(err => console.warn('Error hiding native splash:', err));

    // Dismiss the full-screen React splash overlay after 2 seconds
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <Router>
      <AnimatePresence>
        {showSplash && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: 'easeInOut' }}
            className="fixed inset-0 z-[9999] bg-[#0A192F] select-none pointer-events-none"
          >
            <img
              src="/splash.png"
              alt="Splash Screen"
              className="w-full h-full object-cover"
            />
          </motion.div>
        )}
      </AnimatePresence>
      <AuthProvider>
        <SearchProvider>
          <ScrollToTop />
          <Layout>
            <Suspense fallback={
              <div className="min-h-[60vh] flex items-center justify-center" style={{background: 'transparent'}}>
                <div className="flex flex-col items-center gap-4">
                  <div className="w-10 h-10 border-[3px] border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
                  <span className="text-slate-400 font-bold tracking-widest text-xs uppercase">Loading Quest…</span>
                </div>
              </div>
            }>
              <Routes>
                <Route path="/" element={<CalendarView />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/terms" element={<TermsOfService />} />
                <Route path="/about" element={<AboutUs />} />
                <Route path="/contact" element={<ContactUs />} />
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/profile" element={<ProfileDashboard />} />
                <Route path="/celebration/:postId" element={<CelebrationPage />} />
                <Route path="/posts/:postId" element={<CelebrationPage />} />
                <Route path="/:date" element={<CalendarView />} />
                <Route path="/:date/:slug" element={<CalendarView />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            <Suspense fallback={null}>
              <Chatbot />
            </Suspense>
            <ThemeToggle />
            <IOSInstallBanner />
          </Layout>
        </SearchProvider>
      </AuthProvider>
    </Router>
  );
}
