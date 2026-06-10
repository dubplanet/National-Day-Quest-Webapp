import React from 'react';
import { motion } from 'motion/react';
import { Shield, Eye, Lock, FileText, X, Globe } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const PrivacyPolicy: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="max-w-4xl mx-auto px-4 py-20 relative">
      <motion.button
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={() => navigate('/')}
        className="fixed top-28 right-8 z-50 p-4 bg-white rounded-full shadow-xl border border-slate-100 text-slate-400 hover:text-slate-900 transition-all hover:scale-110 active:scale-95"
      >
        <X className="w-6 h-6" />
      </motion.button>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-[2.5rem] p-8 md:p-16 shadow-2xl border border-slate-100"
      >
        <div className="flex items-center gap-4 mb-12">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white">
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight">Privacy Policy</h1>
        </div>

        <div className="prose prose-slate max-w-none space-y-8 font-medium text-slate-600">
          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Eye className="w-5 h-5 text-indigo-600" />
              Information We Collect
            </h2>
            <p className="mt-4 leading-relaxed">
              We collect information you provide directly to us, such as when you create an account, participate in our community features, or contact our support team. This may include your name, email address, profile picture, and holiday preferences.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Lock className="w-5 h-5 text-indigo-600" />
              How We Use Your Data
            </h2>
            <p className="mt-4 leading-relaxed">
              Your data is used to personalize your National Day Quest experience, including holiday suggestions, community interactions, and celebration reminders. We do not sell your personal information to third parties.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <FileText className="w-5 h-5 text-indigo-600" />
              Cookies & Tracking
            </h2>
            <p className="mt-4 leading-relaxed">
              We use cookies to enhance navigation, study site usage, and assist in our marketing efforts. You can manage your cookie preferences through our cookie banner or your browser settings.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Globe className="w-5 h-5 text-indigo-600" />
              Google AdSense & Third-Party Advertising
            </h2>
            <p className="mt-4 leading-relaxed">
              We partner with Google AdSense to serve advertisements on our website. Google and other third-party vendors use cookies to serve ads based on your prior visits to this website or other sites on the internet. Google's use of advertising cookies enables it and its partners to serve ads to you based on your visits to our site and/or other sites on the Internet.
            </p>
            <p className="mt-2 leading-relaxed">
              You may opt out of personalized advertising by visiting the <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">Google Ads Settings</a> page. Alternatively, you can opt out of a third-party vendor's use of cookies for personalized advertising by visiting <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">www.aboutads.info</a>.
            </p>
          </section>

          <section className="bg-slate-50 p-8 rounded-3xl border border-slate-100">
            <h3 className="text-lg font-black text-slate-900 mb-2">GDPR & CCPA Compliance</h3>
            <p className="text-sm">
              We respect your rights under global privacy regulations. You have the right to access, correct, or delete your personal data at any time through your profile settings.
            </p>
          </section>
        </div>
      </motion.div>
    </div>
  );
};

export default PrivacyPolicy;
