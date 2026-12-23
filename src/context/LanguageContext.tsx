import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Language } from '../types';

const TRANSLATIONS: Record<string, { en: string; bn: string }> = {
  // Brand & Header
  'nav.home': { en: 'Home', bn: 'হোম' },
  'nav.trending': { en: 'Trending', bn: 'ট্রেন্ডিং' },
  'nav.categories': { en: 'Categories', bn: 'ক্যাটাগরি' },
  'nav.creators': { en: 'Creators', bn: 'ক্রিয়েটরস' },
  'nav.premium': { en: 'Premium', bn: 'প্রিমিয়াম' },
  'nav.dashboard': { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  'nav.creatorStudio': { en: 'Creator Studio', bn: 'ক্রিয়েটর স্টুডিও' },
  'nav.admin': { en: 'Admin Panel', bn: 'অ্যাডমিন প্যানেল' },
  'nav.searchPlaceholder': { en: 'Search videos, creators, categories...', bn: 'ভিডিও, ক্রিয়েটর বা ক্যাটাগরি খুঁজুন...' },
  'nav.login': { en: 'Login / Register', bn: 'লগইন / রেজিস্টার' },
  'nav.notifications': { en: 'Notifications', bn: 'নোটিফিকেশন' },
  'nav.logout': { en: 'Logout', bn: 'লগআউট' },
  'nav.saved': { en: 'Saved Videos', bn: 'সংরক্ষিত ভিডিও' },
  'nav.history': { en: 'Watch History', bn: 'ওয়াচ হিস্ট্রি' },
  'nav.safety': { en: 'Safety & Legal', bn: 'নিরাপত্তা ও নীতিমালা' },

  // Homepage
  'home.watchNow': { en: 'Watch Now', bn: 'এখনই দেখুন' },
  'home.trendingTitle': { en: 'Trending Videos', bn: 'ট্রেন্ডিং ভিডিও' },
  'home.latestTitle': { en: 'Latest Videos', bn: 'সর্বশেষ ভিডিও' },
  'home.mostViewedTitle': { en: 'Most Viewed Videos', bn: 'সর্বাধিক দেখা ভিডিও' },
  'home.featuredCreators': { en: 'Featured Creators', bn: 'জনপ্রিয় ক্রিয়েটরস' },
  'home.premiumTitle': { en: 'Premium Videos', bn: 'প্রিমিয়াম ভিডিও' },
  'home.categoriesTitle': { en: 'Browse Categories', bn: 'ক্যাটাগরি সমূহ' },
  'home.viewAll': { en: 'View All', bn: 'সব দেখুন' },
  'home.promoTitle': { en: 'Launch Your Official Creator Channel', bn: 'আপনার অফিশিয়াল ক্রিয়েটর চ্যানেল চালু করুন' },
  'home.promoDesc': {
    en: 'Publish HD and 4K releases, monetize exclusive series, and track audience insights with configurable monthly creator plans.',
    bn: 'এইচডি ও ৪কে ভিডিও প্রকাশ করুন, এক্সক্লুসিভ সিরিজ থেকে আয় করুন এবং মাসিক ক্রিয়েটর প্ল্যানের মাধ্যমে দর্শক অ্যানালিটিক্স দেখুন।',
  },
  'home.promoCta': { en: 'Open Creator Studio', bn: 'ক্রিয়েটর স্টুডিও খুলুন' },
  'home.seePlans': { en: 'Compare Plans', bn: 'প্ল্যান তুলনা করুন' },
  'home.subscribers': { en: 'subscribers', bn: 'সাবস্ক্রাইবার' },
  'home.videos': { en: 'videos', bn: 'ভিডিও' },
  'home.views': { en: 'views', bn: 'ভিউ' },

  // Video & Player
  'video.watchVideo': { en: 'Watch Video', bn: 'ভিডিও দেখুন' },
  'video.unlockToWatch': { en: 'Unlock Video Part', bn: 'ভিডিও পার্ট আনলক করুন' },
  'video.purchaseToWatch': { en: 'Purchase Access', bn: 'অ্যাক্সেস কিনুন' },
  'video.like': { en: 'Like', bn: 'লাইক' },
  'video.liked': { en: 'Liked', bn: 'লাইক করেছেন' },
  'video.saveLater': { en: 'Save Later', bn: 'পরে দেখুন' },
  'video.saved': { en: 'Saved', bn: 'সংরক্ষিত' },
  'video.share': { en: 'Share', bn: 'শেয়ার' },
  'video.download': { en: 'Download', bn: 'ডাউনলোড' },
  'video.report': { en: 'Report Content', bn: 'রিপোর্ট করুন' },
  'video.copyright': { en: 'Copyright Claim', bn: 'কপিরাইট অভিযোগ' },
  'video.comments': { en: 'Comments', bn: 'মন্তব্যসমূহ' },
  'video.addComment': { en: 'Write a respectful comment...', bn: 'একটি শালীন মন্তব্য লিখুন...' },
  'video.postComment': { en: 'Post Comment', bn: 'মন্তব্য পোস্ট করুন' },
  'video.related': { en: 'Related Videos', bn: 'সম্পর্কিত ভিডিও' },
  'video.subscribe': { en: 'Subscribe', bn: 'সাবস্ক্রাইব' },
  'video.subscribed': { en: 'Subscribed', bn: 'সাবস্ক্রাইবড' },
  'video.free': { en: 'Free', bn: 'ফ্রি' },
  'video.premium': { en: 'Premium', bn: 'প্রিমিয়াম' },
  'video.adProtected': { en: '5-Ad Unlock', bn: '৫-অ্যাড আনলক' },

  // Ad Unlock Modal
  'ad.title': { en: 'Unlock Video Part', bn: 'ভিডিও পার্ট আনলক করুন' },
  'ad.completedLabel': { en: 'Ads Completed', bn: 'অ্যাড সম্পন্ন' },
  'ad.openAd': { en: 'Open Ad', bn: 'অ্যাড খুলুন' },
  'ad.verifyStep': { en: 'Verify Step', bn: 'যাচাই করুন' },
  'ad.locked': { en: 'Locked', bn: 'লক করা' },
  'ad.completed': { en: 'Completed', bn: 'সম্পন্ন' },
  'ad.ready': { en: 'Ready', bn: 'প্রস্তুত' },
  'ad.waiting': { en: 'Waiting', bn: 'অপেক্ষা করুন' },
  'ad.watchButton': { en: 'Watch Video', bn: 'ভিডিও দেখুন' },
  'ad.close': { en: 'Close', bn: 'বন্ধ করুন' },

  // Auth
  'auth.loginTitle': { en: 'Sign In to POM POM GROUP', bn: 'POM POM GROUP-এ লগইন করুন' },
  'auth.registerTitle': { en: 'Create Your Account', bn: 'নতুন অ্যাকাউন্ট তৈরি করুন' },
  'auth.emailTab': { en: 'Email + Password', bn: 'ইমেইল + পাসওয়ার্ড' },
  'auth.mobileTab': { en: 'Mobile + Password', bn: 'মোবাইল + পাসওয়ার্ড' },
  'auth.fullName': { en: 'Full Name', bn: 'পূর্ণ নাম' },
  'auth.email': { en: 'Email Address', bn: 'ইমেইল ঠিকানা' },
  'auth.mobile': { en: 'Mobile Number', bn: 'মোবাইল নম্বর' },
  'auth.password': { en: 'Password', bn: 'পাসওয়ার্ড' },
  'auth.confirmPassword': { en: 'Confirm Password', bn: 'পাসওয়ার্ড নিশ্চিত করুন' },
  'auth.submitLogin': { en: 'Sign In', bn: 'লগইন করুন' },
  'auth.submitRegister': { en: 'Create Account', bn: 'অ্যাকাউন্ট তৈরি করুন' },

  // Age Gate
  'age.title': { en: 'Age Verification Required (18+)', bn: 'বয়স যাচাইকরণ প্রয়োজন (১৮+)' },
  'age.desc': {
    en: 'POM POM GROUP hosts creator entertainment and age-restricted sections. Confirm you are 18 years or older to proceed.',
    bn: 'POM POM GROUP-এ ক্রিয়েটর বিনোদন ও বয়স-সীমাবদ্ধ বিভাগ রয়েছে। প্রবেশ করতে আপনার বয়স ১৮ বছর বা তার বেশি তা নিশ্চিত করুন।',
  },
  'age.confirm': { en: 'I am 18 or older — Enter', bn: 'আমার বয়স ১৮+ — প্রবেশ করুন' },
  'age.leave': { en: 'Exit Platform', bn: 'বের হয়ে যান' },

  // Common
  'common.cancel': { en: 'Cancel', bn: 'বাতিল' },
  'common.save': { en: 'Save Changes', bn: 'পরিবর্তন সংরক্ষণ' },
  'common.delete': { en: 'Delete', bn: 'মুছে ফেলুন' },
  'common.approve': { en: 'Approve', bn: 'অনুমোদন' },
  'common.reject': { en: 'Reject', bn: 'প্রত্যাখ্যান' },
  'common.empty': { en: 'No items found.', bn: 'কোনো তথ্য পাওয়া যায়নি।' },
  'common.previewBanner': {
    en: 'Preview mode: Connected to placeholder Cloudflare Worker endpoints until VITE_API_BASE_URL is configured.',
    bn: 'প্রিভিউ মোড: VITE_API_BASE_URL যুক্ত না হওয়া পর্যন্ত প্লেসহোল্ডার Cloudflare Worker এন্ডপয়েন্ট ব্যবহৃত হচ্ছে।',
  },
};

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const STORAGE_KEY = 'ppg_lang';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures
    }
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'bn' : 'en'));

  const t = (key: string, fallback?: string): string => {
    const entry = TRANSLATIONS[key];
    if (!entry) return fallback ?? key;
    return entry[lang];
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
