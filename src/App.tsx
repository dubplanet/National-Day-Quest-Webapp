import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SearchProvider } from './context/SearchContext';
import { Layout } from './components/Layout';
const CalendarView = lazy(() => import('./components/Calendar').then(module => ({ default: module.CalendarView })));

import ScrollToTop from './components/ScrollToTop';
import { motion } from 'motion/react';

const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(module => ({ default: module.AdminDashboard })));
const ProfileDashboard = lazy(() => import('./components/Profile').then(module => ({ default: module.ProfileDashboard })));
const PrivacyPolicy = lazy(() => import('./components/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./components/TermsOfService'));
const AboutUs = lazy(() => import('./components/AboutUs'));
const ContactUs = lazy(() => import('./components/ContactUs'));
const NotFound = lazy(() => import('./components/NotFound'));
const Chatbot = lazy(() => import('./components/Chatbot').then(module => ({ default: module.Chatbot })));

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <SearchProvider>
          <ScrollToTop />
          <Layout>
            <Suspense fallback={
              <div className="min-h-[60vh] flex items-center justify-center bg-slate-50">
                <div className="flex flex-col items-center gap-4">
                  <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                  <span className="text-slate-400 font-bold tracking-tight text-sm uppercase">Loading Quest...</span>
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
                <Route path="/:date" element={<CalendarView />} />
                <Route path="/:date/:slug" element={<CalendarView />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            <Suspense fallback={null}>
              <Chatbot />
            </Suspense>
          </Layout>
        </SearchProvider>
      </AuthProvider>
    </Router>
  );
}
