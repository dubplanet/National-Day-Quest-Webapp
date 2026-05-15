import React from 'react';
import { motion } from 'motion/react';
import { Scale, CheckCircle2, AlertCircle, Bookmark, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const TermsOfService: React.FC = () => {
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
            <Scale className="w-6 h-6" />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight">Terms of Service</h1>
        </div>

        <div className="prose prose-slate max-w-none space-y-8 font-medium text-slate-600">
          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-indigo-600" />
              Acceptance of Terms
            </h2>
            <p className="mt-4 leading-relaxed">
              By accessing or using National Day Quest, you agree to be bound by these Terms of Service. If you do not agree to all of these terms, do not use the our services.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Bookmark className="w-5 h-5 text-indigo-600" />
              User Responsibilities
            </h2>
            <p className="mt-4 leading-relaxed">
              Users are responsible for maintaining the confidentiality of their accounts and for all activities that occur under their account. You agree to use the platform for lawful celebration and community sharing purposes only.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-indigo-600" />
              Limitation of Liability
            </h2>
            <p className="mt-4 leading-relaxed">
              National Day Quest provides information about national days for entertainment purposes. We are not liable for any inaccuracies or the outcome of any celebration activities suggested by the platform.
            </p>
          </section>

          <section className="bg-slate-50 p-8 rounded-3xl border border-slate-100">
            <h3 className="text-lg font-black text-slate-900 mb-2">Governing Law</h3>
            <p className="text-sm">
              These terms shall be governed by and construed in accordance with the laws of the jurisdiction in which our company is headquartered, without regard to its conflict of law provisions.
            </p>
          </section>
        </div>
      </motion.div>
    </div>
  );
};

export default TermsOfService;
