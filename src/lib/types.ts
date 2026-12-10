export type Role = 'couple' | 'admin';
export type Visibility = 'public' | 'unlisted' | 'private';
export type WishlistCategory = 'physical' | 'experience' | 'goal';
export type ItemStatus = 'active' | 'completed' | 'archived';
export type MessageStatus = 'pending' | 'approved' | 'rejected';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  phone: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  notificationPrefs: {
    contributions: boolean;
    guestbook: boolean;
    weeklySummary: boolean;
  };
  createdAt: string;
  lastLoginAt: string | null;
}

export interface Wedding {
  id: string;
  slug: string;
  partnerOne: string;
  partnerTwo: string;
  weddingDate: string | null;
  venue: string | null;
  city: string | null;
  country: string | null;
  story: string | null;
  description: string | null;
  coverImageUrl: string | null;
  theme: string;
  visibility: Visibility;
  currency: string;
  allowAnonymous: boolean;
  showContributorNames: boolean;
  showGuestbook: boolean;
  showGoalAmounts: boolean;
  thankYouNote: string | null;
  createdAt: string;
  updatedAt: string;
  shareUrl: string;
}

export interface Totals {
  raised: number;
  goal: number;
  contributorCount: number;
  contributionCount: number;
  itemCount: number;
  fundedCount: number;
  progress: number;
}

export interface WeddingSummary extends Wedding {
  totals: Totals;
  isOwner: boolean;
}

export interface WishlistItem {
  id: string;
  weddingId: string;
  title: string;
  description: string | null;
  category: WishlistCategory;
  imageUrl: string | null;
  targetAmount: number;
  minContribution: number;
  allowOverfunding: boolean;
  status: ItemStatus;
  visibility: Visibility;
  sortOrder: number;
  contributed: number;
  remaining: number;
  progress: number;
  contributorCount: number;
  isFunded: boolean;
  createdAt: string;
}

export interface Contribution {
  id: string;
  itemId: string | null;
  itemTitle: string | null;
  guestName: string;
  guestEmail: string;
  message: string | null;
  amount: number;
  currency: string;
  isAnonymous: boolean;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  receiptCode: string;
  createdAt: string;
  verifiedAt: string | null;
  payment: {
    provider: string;
    status: string;
    providerPaymentId: string | null;
    method: string | null;
    refundedAmount: number;
    signatureVerified: boolean;
  } | null;
}

export interface GuestMessage {
  id: string;
  guestName: string;
  message: string;
  status: MessageStatus;
  isAnonymous: boolean;
  createdAt: string;
  moderatedAt: string | null;
}

export interface WeddingEvent {
  id: string;
  title: string;
  eventDate: string | null;
  startTime: string | null;
  venue: string | null;
  address: string | null;
  dressCode: string | null;
  notes: string | null;
  sortOrder: number;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
  hasMore?: boolean;
}

export interface Analytics {
  visits: {
    total: number;
    unique: number;
    series: { date: string; views: number; visitors: number }[];
  };
  contributions: {
    total: number;
    count: number;
    contributors: number;
    series: { date: string; amount: number; count: number }[];
  };
  wishlist: { items: number; funded: number; goal: number; raised: number; progress: number };
  conversionRate: number;
  categories: { category: WishlistCategory; amount: number }[];
  topItems: { id: string; title: string; contributed: number; targetAmount: number; progress: number }[];
}

export interface Receipt {
  code: string;
  amount: number;
  currency: string;
  status: string;
  guestName: string;
  itemTitle: string | null;
  wedding: { partnerOne: string; partnerTwo: string; slug: string; weddingDate: string | null } | null;
  provider: string | null;
  method: string | null;
  paymentId: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface PublicWeddingPayload {
  wedding: Wedding;
  wishlist: WishlistItem[];
  events: WeddingEvent[];
  messages: GuestMessage[];
}

export interface CheckoutResponse {
  contributionId: string;
  receiptCode: string;
  amount: number;
  itemTitle: string;
  order: {
    id: string;
    amount: number;
    currency: string;
    provider: string;
    keyId?: string | null;
  };
  sandbox?: {
    orderId: string;
    paymentId: string;
    signature: string;
    method: string;
  } | null;
}

export interface OverviewPayload {
  wedding: Wedding;
  totals: Totals;
  wishlist: WishlistItem[];
  recentContributions: Contribution[];
  pendingMessages: number;
}
