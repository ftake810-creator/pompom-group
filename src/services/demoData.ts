import type {
  AdGroup,
  AdSlot,
  CategoryItem,
  ContentReport,
  CreatorChannel,
  MembershipPlan,
  NotificationItem,
  PaymentRecord,
  SiteSettings,
  TransactionRecord,
  UserProfile,
  VideoComment,
  VideoItem,
} from '../types';
import { PLATFORM_AD_URLS } from '../utils/adPool';

/**
 * POM POM GROUP — Clean Baseline Configuration (Zero Demo Content)
 *
 * All posts, users, creators, views, banners, and settings come exclusively
 * from the live Cloudflare Worker + D1 database (`pom-pom-group-db`).
 * All fake/sample/placeholder videos, creators, views, and statistics have been removed.
 */

export const DEMO_CATEGORIES: CategoryItem[] = [
  {
    id: 'cat-trending',
    slug: 'trending',
    nameEn: 'Trending',
    nameBn: 'ট্রেন্ডিং',
    descriptionEn: 'Most viewed image posts across POM POM GROUP.',
    descriptionBn: 'POM POM GROUP-এর সর্বাধিক দেখা পোস্টসমূহ।',
    enabled: true,
    videoCount: 0,
  },
  {
    id: 'cat-bengali',
    slug: 'bengali',
    nameEn: 'Bengali',
    nameBn: 'বাংলা',
    descriptionEn: 'Original Bengali stories, culture, and visual collections.',
    descriptionBn: 'মৌলিক বাংলা গল্প, সংস্কৃতি ও ভিজ্যুয়াল সংগ্রহ।',
    enabled: true,
    videoCount: 0,
  },
  {
    id: 'cat-entertainment',
    slug: 'entertainment',
    nameEn: 'Entertainment',
    nameBn: 'বিনোদন',
    descriptionEn: 'Entertainment posts and creator showcases.',
    descriptionBn: 'বিনোদন পোস্ট ও ক্রিয়েটর শোকেস।',
    enabled: true,
    videoCount: 0,
  },
  {
    id: 'cat-lifestyle',
    slug: 'lifestyle',
    nameEn: 'Lifestyle',
    nameBn: 'লাইফস্টাইল',
    descriptionEn: 'Photography, urban living, and visual diaries.',
    descriptionBn: 'ফটোগ্রাফি, নগর জীবন ও ভিজ্যুয়াল ডায়েরি।',
    enabled: true,
    videoCount: 0,
  },
  {
    id: 'cat-music',
    slug: 'music',
    nameEn: 'Music',
    nameBn: 'সংগীত',
    descriptionEn: 'Live sessions, album covers, and music stories.',
    descriptionBn: 'লাইভ সেশন, অ্যালবাম কভার ও সংগীত গল্প।',
    enabled: true,
    videoCount: 0,
  },
  {
    id: 'cat-premium',
    slug: 'premium',
    nameEn: 'Premium',
    nameBn: 'প্রিমিয়াম',
    descriptionEn: 'Exclusive creator editions and special collections.',
    descriptionBn: 'এক্সক্লুসিভ ক্রিয়েটর এডিশন ও বিশেষ সংগ্রহ।',
    enabled: true,
    videoCount: 0,
  },
];

export const DEMO_CREATORS: CreatorChannel[] = [];
export const DEMO_VIDEOS: VideoItem[] = [];
export const DEMO_CATALOG_USERS: UserProfile[] = [];

export const DEMO_AD_GROUPS: AdGroup[] = [
  {
    id: 'grp-standard',
    name: 'Standard 5-Step Unlock',
    description: 'Default five-advertisement countdown sequence with 1-hour access window.',
    requiredAds: 5,
    countdownSeconds: 5,
    unlockDurationMinutes: 60,
    enabled: true,
    requiresServerVerification: true,
  },
];

export const DEMO_ADS: AdSlot[] = PLATFORM_AD_URLS.map((targetUrl, index) => {
  const num = String(index + 1).padStart(2, '0');
  let networkName = 'Partner Link';
  try {
    networkName = new URL(targetUrl).hostname;
  } catch {
    networkName = 'Partner Link';
  }
  return {
    id: `ad-pool-${num}`,
    groupId: 'grp-standard',
    order: index + 1,
    titleEn: `Sponsor Link ${num}`,
    titleBn: `স্পনসর লিংক ${num}`,
    networkName,
    targetUrl,
    enabled: true,
    impressions: 0,
    verifiedCompletions: 0,
    policyCompliant: true,
  };
});

export const DEMO_PLANS: MembershipPlan[] = [
  {
    id: 'plan-basic',
    nameEn: 'Basic Creator',
    nameBn: 'বেসিক ক্রিয়েটর',
    priceBdt: 499,
    durationDays: 30,
    descriptionEn: 'For emerging creators publishing regular image posts.',
    descriptionBn: 'নিয়মিত ইমেজ পোস্ট প্রকাশকারী নতুন ক্রিয়েটরদের জন্য।',
    featuresEn: [
      'Up to 12 image posts per month',
      'Standard channel branding',
      'Real views and likes tracking',
      'Automatic 5-ad assignment per post',
    ],
    featuresBn: [
      'মাসে সর্বোচ্চ ১২টি ইমেজ পোস্ট',
      'স্ট্যান্ডার্ড চ্যানেল ব্র্যান্ডিং',
      'বাস্তব ভিউ ও লাইক ট্র্যাকিং',
      'প্রতিটি পোস্টে স্বয়ংক্রিয় ৫টি অ্যাড',
    ],
    active: true,
    maxUploadsPerMonth: 12,
    revenueSharePercent: 70,
  },
  {
    id: 'plan-pro',
    nameEn: 'Pro Creator',
    nameBn: 'প্রো ক্রিয়েটর',
    priceBdt: 1299,
    durationDays: 30,
    descriptionEn: 'For active creators growing bilingual audiences.',
    descriptionBn: 'দ্বিভাষিক দর্শক বাড়ানোর জন্য সক্রিয় ক্রিয়েটরদের প্ল্যান।',
    featuresEn: [
      'Up to 50 image posts per month',
      'High-resolution thumbnail display',
      'Priority review queue',
      'Automatic 5-ad protection per post',
    ],
    featuresBn: [
      'মাসে সর্বোচ্চ ৫০টি ইমেজ পোস্ট',
      'হাই-রেজোলিউশন থাম্বনেইল প্রদর্শন',
      'অগ্রাধিকার রিভিউ কিউ',
      'প্রতিটি পোস্টে স্বয়ংক্রিয় ৫টি অ্যাড সুরক্ষা',
    ],
    popular: true,
    active: true,
    maxUploadsPerMonth: 50,
    revenueSharePercent: 80,
  },
  {
    id: 'plan-premium',
    nameEn: 'Premium Creator',
    nameBn: 'প্রিমিয়াম ক্রিয়েটর',
    priceBdt: 2499,
    durationDays: 30,
    descriptionEn: 'For studios needing unlimited posting capacity.',
    descriptionBn: 'সীমাহীন পোস্ট করার সুবিধাসহ স্টুডিওদের জন্য।',
    featuresEn: [
      'Unlimited monthly image posts',
      'Priority editorial approval',
      'Full real audience statistics',
      'Dedicated creator support',
    ],
    featuresBn: [
      'সীমাহীন মাসিক ইমেজ পোস্ট',
      'অগ্রাধিকারভিত্তিক অনুমোদন',
      'সম্পূর্ণ বাস্তব দর্শক পরিসংখ্যান',
      'ডেডিকেটেড ক্রিয়েটর সাপোর্ট',
    ],
    active: true,
    maxUploadsPerMonth: 999,
    revenueSharePercent: 85,
  },
];

export const DEMO_PAYMENTS: PaymentRecord[] = [];
export const DEMO_TRANSACTIONS: TransactionRecord[] = [];
export const DEMO_REPORTS: ContentReport[] = [];
export const DEMO_COMMENTS: VideoComment[] = [];
export const DEMO_NOTIFICATIONS: NotificationItem[] = [];

export const DEMO_SITE_SETTINGS: SiteSettings = {
  siteName: 'POM POM GROUP',
  taglineEn: 'Premium Bengali & Global Creator Platform',
  taglineBn: 'প্রিমিয়াম বাংলা ও গ্লোবাল ক্রিয়েটর প্ল্যাটফর্ম',
  logoText: 'POM POM GROUP',
  logoImageUrl: '',
  heroTitleOverrideEn: '',
  heroTitleOverrideBn: '',
  primaryAccentHex: '#D90429',
  ageGateEnabled: true,
  minimumAge: 18,
  requireConsentDeclaration: true,
  defaultUnlockMinutes: 60,
  defaultAdCount: 5,
  randomAdsPerVideo: 5,
  defaultCountdownSeconds: 5,
  maintenanceMode: false,
  showHeroSection: true,
  showTrendingSection: true,
  showLatestSection: true,
  showMostViewedSection: true,
  showCreatorsSection: true,
  showPremiumSection: true,
  showPromoBanner: true,
  privacyPolicyEn:
    'POM POM GROUP runs its own independent authentication system backed by Cloudflare Workers and Cloudflare D1. Passwords are salted and hashed using PBKDF2-SHA256, sessions use HTTP-only cookies with SHA-256 token hashes stored server-side, and protected administrator credentials are never exposed to the client.',
  privacyPolicyBn:
    'POM POM GROUP নিজস্ব স্বাধীন অথেন্টিকেশন সিস্টেম ব্যবহার করে (Cloudflare Workers ও Cloudflare D1)। পাসওয়ার্ড PBKDF2-SHA256 দিয়ে হ্যাশ করা হয়, সেশন HTTP-only কুকির মাধ্যমে সংরক্ষিত থাকে এবং অ্যাডমিন তথ্য কখনোই পাবলিকলি প্রকাশ করা হয় না।',
  termsEn:
    'Creators must confirm legal ownership and explicit participant consent for every upload. Content involving minors or non-consensual material is strictly prohibited and results in immediate removal and account suspension.',
  termsBn:
    'প্রতিটি পোস্ট আপলোডের জন্য ক্রিয়েটরকে মালিকানা ও সংশ্লিষ্ট সকলের সম্মতি নিশ্চিত করতে হবে। অপ্রাপ্তবয়স্ক বা সম্মতিবিহীন যেকোনো কন্টেন্ট সম্পূর্ণ নিষিদ্ধ এবং তাৎক্ষণিকভাবে অপসারণ করা হবে।',
  banners: [],
  appDownload: {
    appName: 'POM POM GROUP',
    version: '1.0.0',
    apkUrl: '',
    apkSizeLabel: 'TBA',
    minAndroidVersion: 'Android 8.0+',
    releaseNotesEn:
      'Official Android APK build is being prepared. You can install the fast Web App directly to your home screen today from Chrome or Safari.',
    releaseNotesBn:
      'অফিসিয়াল অ্যান্ড্রয়েড APK সংস্করণ প্রস্তুতির পথে রয়েছে। এখনই Chrome বা Safari থেকে সরাসরি আপনার হোম স্ক্রিনে দ্রুত Web App ইনস্টল করতে পারেন।',
    comingSoon: true,
    updatedAt: new Date().toISOString().slice(0, 10),
  },
};
