import { z } from 'zod';

const name = z.string().trim().min(1).max(80);
const optionalText = (max: number) => z.string().trim().max(max).optional();
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .optional()
  .nullable();

export const registerSchema = z.object({
  fullName: name,
  email: z.email().max(160),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
  partnerName: optionalText(80),
  weddingDate: dateString,
});

export const loginSchema = z.object({
  email: z.email().max(160),
  password: z.string().min(1, 'Enter your password').max(200),
});

export const passwordResetRequestSchema = z.object({ email: z.email().max(160) });

export const passwordResetConfirmSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, 'Use at least 8 characters').max(200),
});

export const profileUpdateSchema = z.object({
  fullName: name.optional(),
  phone: optionalText(24),
  avatarUrl: optionalText(500),
  notificationPrefs: z
    .object({
      contributions: z.boolean(),
      guestbook: z.boolean(),
      weeklySummary: z.boolean(),
    })
    .partial()
    .optional(),
});

const weddingBase = {
  partnerOne: name,
  partnerTwo: name,
  weddingDate: dateString,
  venue: optionalText(160),
  city: optionalText(80),
  country: optionalText(80),
  story: optionalText(4000),
  description: optionalText(600),
  coverImageUrl: optionalText(500),
  theme: z.enum(['ivory', 'sage', 'champagne', 'espresso']).optional(),
  visibility: z.enum(['public', 'unlisted', 'private']).optional(),
  allowAnonymous: z.boolean().optional(),
  showContributorNames: z.boolean().optional(),
  showGuestbook: z.boolean().optional(),
  showGoalAmounts: z.boolean().optional(),
  thankYouNote: optionalText(600),
};

export const weddingCreateSchema = z.object({
  ...weddingBase,
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens')
    .min(3)
    .max(70)
    .optional(),
});

export const weddingUpdateSchema = z.object(weddingBase).partial();

export const weddingEventSchema = z.object({
  title: z.string().trim().min(1).max(80),
  eventDate: dateString,
  startTime: optionalText(20),
  venue: optionalText(160),
  address: optionalText(240),
  dressCode: optionalText(80),
  notes: optionalText(400),
});

const paise = z.number().int().min(0);

export const wishlistItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: optionalText(1200),
  category: z.enum(['physical', 'experience', 'goal']),
  imageUrl: optionalText(500),
  targetAmount: paise.min(1, 'Set a target amount'),
  minContribution: paise.optional(),
  allowOverfunding: z.boolean().optional(),
  visibility: z.enum(['public', 'private']).optional(),
  status: z.enum(['active', 'completed', 'archived']).optional(),
  sortOrder: z.number().int().optional(),
});

export const wishlistUpdateSchema = wishlistItemSchema.partial();

export const contributionCheckoutSchema = z.object({
  itemId: z.string().min(3).max(80),
  amount: z.number().int().min(1),
  guestName: z.string().trim().min(1).max(80),
  guestEmail: z.email().max(160),
  message: optionalText(500),
  isAnonymous: z.boolean().optional(),
});

export const paymentVerifySchema = z.object({
  contributionId: z.string().min(3).max(80),
  razorpayOrderId: z.string().min(3).max(120),
  razorpayPaymentId: z.string().min(3).max(120),
  razorpaySignature: z.string().min(10).max(200),
});

export const guestMessageSchema = z.object({
  guestName: z.string().trim().min(1).max(80),
  guestEmail: z.email().max(160).optional(),
  message: z.string().trim().min(2).max(1000),
  isAnonymous: z.boolean().optional(),
});

export const moderateMessageSchema = z.object({ status: z.enum(['approved', 'rejected', 'pending']) });

export const refundSchema = z.object({
  amount: z.number().int().min(1).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const adminUserUpdateSchema = z.object({
  role: z.enum(['couple', 'admin']).optional(),
  fullName: name.optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type WeddingCreateInput = z.infer<typeof weddingCreateSchema>;
export type WishlistItemInput = z.infer<typeof wishlistItemSchema>;
export type ContributionCheckoutInput = z.infer<typeof contributionCheckoutSchema>;
