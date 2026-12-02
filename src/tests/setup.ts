import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  if (typeof document !== 'undefined') cleanup();
});

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://kyzdwppqtmvumxitfgjz.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.test-signature';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';
process.env.STRIPE_SECRET_KEY = 'sk_test_123456789';
process.env.STRIPE_MODE = 'test';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
process.env.COMMISSION_PERCENT = '10';
process.env.HOLD_DAYS = '7';
process.env.MIN_WITHDRAWAL = '1000';
process.env.MAX_WITHDRAWAL = '500000';
