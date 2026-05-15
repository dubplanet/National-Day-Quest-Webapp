import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SearchProvider } from './context/SearchContext';
import { Layout } from './components/Layout';
import { CalendarView } from './components/Calendar';
import { Chatbot } from './components/Chatbot';
import { AdminDashboard } from './components/AdminDashboard';
import { ProfileDashboard } from './components/Profile';
import PrivacyPolicy from './components/PrivacyPolicy';
import TermsOfService from './components/TermsOfService';
import ScrollToTop from './components/ScrollToTop';
import { motion } from 'motion/react';

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <SearchProvider>
          <ScrollToTop />
          <Layout>
            <Routes>
              <Route path="/" element={<CalendarView />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/profile" element={<ProfileDashboard />} />
              <Route path="/:date" element={<CalendarView />} />
              <Route path="/:date/:slug" element={<CalendarView />} />
            </Routes>
            <Chatbot />
          </Layout>
        </SearchProvider>
      </AuthProvider>
    </Router>
  );
}
