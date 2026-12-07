import path from 'node:path';

function env(name: string, fallback = ''): string {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : fallback;
}

const port = Number(env('PORT', '4000'));
const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  port,
  host: '0.0.0.0',
  appUrl: env('APP_URL', `http://localhost:${port}`),
  databaseFile: env('DATABASE_FILE', path.join(process.cwd(), 'data', 'aavira.db')),
  uploadsDir: env('UPLOADS_DIR', path.join(process.cwd(), 'uploads')),
  maxUploadBytes: 4 * 1024 * 1024,
  session: {
    cookie: 'aavira_session',
    csrfCookie: 'aavira_csrf',
    ttlMs: 30 * 24 * 60 * 60 * 1000,
  },
  payments: {
    keyId: env('RAZORPAY_KEY_ID'),
    keySecret: env('RAZORPAY_KEY_SECRET'),
    webhookSecret: env('RAZORPAY_WEBHOOK_SECRET'),
    sandboxSecret: env('PAYMENT_SANDBOX_SECRET', 'aavira-sandbox-secret'),
  },
  email: {
    resendKey: env('RESEND_API_KEY'),
    from: env('EMAIL_FROM', 'AAVIRA <wishes@aavira.in>'),
  },
  seedDemo: env('SEED_DEMO', 'true') !== 'false',
  admin: {
    email: env('ADMIN_EMAIL', 'admin@aavira.in').toLowerCase(),
    password: env('ADMIN_PASSWORD'),
  },
  currency: 'INR',
  limits: {
    minContributionPaise: 100_00,
    maxContributionPaise: 5_00_000_00,
  },
} as const;

/** Razorpay is used when real test/live keys exist, otherwise the sandbox provider. */
export function paymentMode(): 'razorpay' | 'sandbox' {
  return config.payments.keyId && config.payments.keySecret ? 'razorpay' : 'sandbox';
}

export function webhookSecret(): string {
  return paymentMode() === 'razorpay'
    ? config.payments.webhookSecret || config.payments.keySecret
    : config.payments.sandboxSecret;
}

/** Secret used to verify Razorpay's `order_id|payment_id` checkout signature. */
export function checkoutSecret(): string {
  return paymentMode() === 'razorpay' ? config.payments.keySecret : config.payments.sandboxSecret;
}
