export type Role = 'couple' | 'admin';
export type Visibility = 'public' | 'unlisted' | 'private';
export type WishlistCategory = 'physical' | 'experience' | 'goal';
export type ContributionStatus = 'pending' | 'verified' | 'failed' | 'refunded';
export type PaymentStatus = 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
export type MessageStatus = 'pending' | 'approved' | 'rejected';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: Role;
  phone: string | null;
  avatar_url: string | null;
  email_verified: number;
  notification_prefs: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  id: string;
  user_id: string;
  csrf_token: string;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  expires_at: string;
}

export interface WeddingRow {
  id: string;
  slug: string;
  owner_id: string;
  partner_one: string;
  partner_two: string;
  wedding_date: string | null;
  venue: string | null;
  city: string | null;
  country: string;
  story: string | null;
  description: string | null;
  cover_image_url: string | null;
  theme: string;
  visibility: Visibility;
  currency: string;
  allow_anonymous: number;
  show_contributor_names: number;
  show_guestbook: number;
  show_goal_amounts: number;
  thank_you_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface WishlistItemRow {
  id: string;
  wedding_id: string;
  title: string;
  description: string | null;
  category: WishlistCategory;
  image_url: string | null;
  target_amount: number;
  min_contribution: number;
  allow_overfunding: number;
  status: 'active' | 'completed' | 'archived';
  visibility: 'public' | 'private';
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ContributionRow {
  id: string;
  wedding_id: string;
  item_id: string;
  payment_id: string | null;
  guest_name: string;
  guest_email: string;
  message: string | null;
  amount: number;
  currency: string;
  is_anonymous: number;
  status: ContributionStatus;
  receipt_code: string;
  ip: string | null;
  created_at: string;
  verified_at: string | null;
}

export interface PaymentRow {
  id: string;
  contribution_id: string;
  provider: 'razorpay' | 'sandbox';
  provider_order_id: string;
  provider_payment_id: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: string | null;
  signature_verified: number;
  refunded_amount: number;
  raw_payload: string | null;
  created_at: string;
  updated_at: string;
}

export interface GuestMessageRow {
  id: string;
  wedding_id: string;
  guest_name: string;
  guest_email: string | null;
  message: string;
  status: MessageStatus;
  is_anonymous: number;
  ip: string | null;
  created_at: string;
  moderated_at: string | null;
  moderated_by: string | null;
}

export interface WeddingEventRow {
  id: string;
  wedding_id: string;
  title: string;
  event_date: string | null;
  start_time: string | null;
  venue: string | null;
  address: string | null;
  dress_code: string | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: string | null;
  ip: string | null;
  created_at: string;
}
