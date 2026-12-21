import 'server-only';

function read(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export const env = {
  appUrl: read('NEXT_PUBLIC_APP_URL'),
  databaseUrl: read('DATABASE_URL'),
  appSecret: read('APP_SECRET'),
  ownerPassword: read('OWNER_PASSWORD'),
  supabaseUrl: read('SUPABASE_URL') ?? read('NEXT_PUBLIC_SUPABASE_URL'),
  supabaseServiceKey: read('SUPABASE_SERVICE_ROLE_KEY'),
  storageBucket: read('STORAGE_BUCKET') ?? 'print-files',
  localStorageDir: read('LOCAL_STORAGE_DIR') ?? '.data/files',
  razorpayKeyId: read('RAZORPAY_KEY_ID') ?? read('NEXT_PUBLIC_RAZORPAY_KEY_ID'),
  razorpayKeySecret: read('RAZORPAY_KEY_SECRET'),
  razorpayWebhookSecret: read('RAZORPAY_WEBHOOK_SECRET'),
  cronSecret: read('CRON_SECRET'),
  allowTestPayments: read('ALLOW_TEST_PAYMENTS') === 'true' || process.env.NODE_ENV !== 'production',
};

export type PaymentMode = 'razorpay' | 'test' | 'off';

export function paymentMode(): PaymentMode {
  if (env.razorpayKeyId && env.razorpayKeySecret) return 'razorpay';
  if (env.allowTestPayments) return 'test';
  return 'off';
}

export function storageMode(): 'supabase' | 'local' {
  return env.supabaseUrl && env.supabaseServiceKey ? 'supabase' : 'local';
}

/** Problems that stop the service from working. Shown on the owner dashboard. */
export function setupProblems(): string[] {
  const p: string[] = [];
  if (!env.databaseUrl) p.push('DATABASE_URL is not set. Orders cannot be stored.');
  if (!env.appSecret || env.appSecret.length < 32) p.push('APP_SECRET must be set to a random string of at least 32 characters.');
  if (!env.ownerPassword) p.push('OWNER_PASSWORD is not set, so nobody can sign in to the dashboard.');
  if (paymentMode() === 'off') p.push('Razorpay keys are missing, so customers cannot pay.');
  if (paymentMode() === 'razorpay' && !env.razorpayWebhookSecret)
    p.push('RAZORPAY_WEBHOOK_SECRET is missing. Payments still work, but a customer who closes the tab mid-payment will not be queued until they reopen it.');
  if (storageMode() === 'local' && process.env.VERCEL) p.push('File storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  return p;
}
