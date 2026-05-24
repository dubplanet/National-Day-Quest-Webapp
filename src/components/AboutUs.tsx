import React from 'react';
import { motion } from 'motion/react';
import { Sparkles, Trophy, Users, Heart, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const AboutUs: React.FC = () => {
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
            <Users className="w-6 h-6" />
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight">About Us</h1>
        </div>

        <div className="prose prose-slate max-w-none space-y-8 font-medium text-slate-600">
          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Our Mission
            </h2>
            <p className="mt-4 leading-relaxed">
              At National Day Quest, we believe that every day brings a reason to celebrate. Our mission is to connect people around the world by discovering, tracking, and celebrating unique national days, cultural observances, and fun historic milestones. We want to bring joy, learning, and curiosity into your daily routine.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Trophy className="w-5 h-5 text-indigo-600" />
              Gamified Discovery
            </h2>
            <p className="mt-4 leading-relaxed">
              We've turned celebration into a game! Earn XP, level up your Seeker status, solve daily trivia challenges, set custom event alerts, and form alliances to earn badges. Celebration is better together, and our interactive quests are designed to be fun for all ages.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
              <Heart className="w-5 h-5 text-indigo-600" />
              Join the Alliance
            </h2>
            <p className="mt-4 leading-relaxed">
              Whether you are here to scan daily deals, test your knowledge, or share celebration journals in the community, you are part of a global league of adventurers. Start exploring today and build your ultimate streak!
            </p>
          </section>
        </div>
      </motion.div>
    </div>
  );
};

export default AboutUs;
