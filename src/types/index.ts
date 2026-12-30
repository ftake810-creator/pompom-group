export type Language = 'en' | 'bn';

export type UserRole = 'user' | 'creator' | 'admin';

export type AccountStatus = 'active' | 'suspended' | 'pending';

export type ContentStatus = 'approved' | 'pending' | 'rejected' | 'removed';

export type AccessType = 'free' | 'ad_gated' | 'premium';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  avatarUrl?: string;
  avatarTone: string;
  role: UserRole;
  status: AccountStatus;
  joinedAt: string;
  membershipPlanId?: string;
  membershipExpiresAt?: string;
  verifiedByBackend: boolean;
  purchasedVideoIds: string[];
  subscribedChannelIds: string[];
  canUpload?: boolean;
}

export interface CategoryItem {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string;
  descriptionBn: string;
  enabled: boolean;
  videoCount: number;
}

export interface CreatorChannel {
  id: string;
  ownerId: string;
  name: string;
  handle: string;
  description: string;
  logoUrl?: string;
  bannerUrl?: string;
  accentTone: string;
  subscribers: number;
  totalViews: number;
  videosCount: number;
  status: AccountStatus;
  verified: boolean;
  createdAt: string;
  consentDeclared: boolean;
}

export interface VideoItem {
  id: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  fallbackGradient: string;
  durationSec: number;
  views: number;
  likes: number;
  uploadDate: string;
  createdAt?: string;
  categorySlug: string;
  channelId: string;
  creatorName: string;
  hd: boolean;
  qualityOptions: string[];
  accessType: AccessType;
  priceBdt?: number;
  downloadAllowed: boolean;
  ageRestricted: boolean;
  adGroupId?: string;
  /** Five unique advertisement URLs permanently assigned to this video record. */
  assignedAdUrls?: string[];
  status: ContentStatus;
  featuredHero?: boolean;
  trending?: boolean;
  commentsCount: number;
  consentDeclared: boolean;
  /** 'image_post' for single-image video-style posts (default), 'video' for legacy multi-part video rows. */
  contentType?: 'image_post' | 'video';
  /** Protected stream path is never exposed in public frontend payloads. */
  protectedStreamRequired: boolean;
}

export interface VideoComment {
  id: string;
  videoId: string;
  userId: string;
  authorName: string;
  authorTone: string;
  content: string;
  createdAt: string;
  likes: number;
  status: 'visible' | 'flagged' | 'removed';
}

export interface AdSlot {
  id: string;
  groupId: string;
  order: number;
  titleEn: string;
  titleBn: string;
  networkName: string;
  targetUrl: string;
  enabled: boolean;
  impressions: number;
  verifiedCompletions: number;
  policyCompliant: boolean;
}

export interface AdGroup {
  id: string;
  name: string;
  description: string;
  requiredAds: number;
  countdownSeconds: number;
  unlockDurationMinutes: number;
  enabled: boolean;
  requiresServerVerification: boolean;
}

export interface AdUnlockSession {
  videoId: string;
  groupId: string;
  completedAdIds: string[];
  unlockedUntil?: string;
  serverVerified: boolean;
  linkVisitOnly?: boolean;
  previewMode?: boolean;
}

export interface MembershipPlan {
  id: string;
  nameEn: string;
  nameBn: string;
  priceBdt: number;
  durationDays: number;
  descriptionEn: string;
  descriptionBn: string;
  featuresEn: string[];
  featuresBn: string[];
  popular?: boolean;
  active: boolean;
  maxUploadsPerMonth: number;
  revenueSharePercent: number;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userName: string;
  purpose: 'membership' | 'premium_video';
  itemTitle: string;
  amountBdt: number;
  method: 'bKash' | 'Nagad' | 'Card' | 'Bank';
  status: 'verified' | 'pending' | 'failed' | 'refunded';
  referenceCode: string;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  paymentId: string;
  creatorName?: string;
  grossBdt: number;
  platformFeeBdt: number;
  netBdt: number;
  type: 'sale' | 'subscription' | 'payout';
  status: 'settled' | 'pending' | 'held';
  timestamp: string;
}

export interface ContentReport {
  id: string;
  targetType: 'video' | 'comment' | 'channel';
  targetId: string;
  targetTitle: string;
  reason: 'copyright' | 'safety' | 'non_consensual' | 'minor_safety' | 'spam' | 'other';
  reporterName: string;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  createdAt: string;
}

export type NotificationType =
  | 'new_video'
  | 'creator_update'
  | 'membership_expiry'
  | 'payment_status'
  | 'comment'
  | 'like'
  | 'announcement';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  titleEn: string;
  titleBn: string;
  messageEn: string;
  messageBn: string;
  timestamp: string;
  read: boolean;
  linkTo?: string;
}

export interface SiteBanner {
  id: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  imageUrl: string;
  linkTo: string;
  active: boolean;
  order: number;
}

export interface AppDownloadSettings {
  appName: string;
  version: string;
  apkUrl: string;
  apkSizeLabel: string;
  minAndroidVersion: string;
  releaseNotesEn: string;
  releaseNotesBn: string;
  comingSoon: boolean;
  updatedAt: string;
}

export interface SiteSettings {
  siteName: string;
  taglineEn: string;
  taglineBn: string;
  logoText: string;
  logoImageUrl?: string;
  heroTitleOverrideEn: string;
  heroTitleOverrideBn: string;
  primaryAccentHex: string;
  ageGateEnabled: boolean;
  minimumAge: number;
  requireConsentDeclaration: boolean;
  defaultUnlockMinutes: number;
  defaultAdCount: number;
  randomAdsPerVideo?: number;
  defaultCountdownSeconds: number;
  maintenanceMode: boolean;
  showHeroSection: boolean;
  showTrendingSection: boolean;
  showLatestSection: boolean;
  showMostViewedSection: boolean;
  showCreatorsSection: boolean;
  showPremiumSection: boolean;
  showPromoBanner: boolean;
  privacyPolicyEn: string;
  privacyPolicyBn: string;
  termsEn: string;
  termsBn: string;
  banners?: SiteBanner[];
  appDownload?: AppDownloadSettings;
  customCategories?: CategoryItem[];
}

export interface ToastMessage {
  id: string;
  variant: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}
