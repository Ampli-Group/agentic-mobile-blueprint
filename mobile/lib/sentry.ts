import * as Sentry from '@sentry/react-native';

export function initSentry() {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  
  if (!dsn) {
    console.warn('⚠️ EXPO_PUBLIC_SENTRY_DSN not set - Sentry error tracking disabled');
    return;
  }

  Sentry.init({
    dsn,
    tracesSampleRate: 1.0,
    attachScreenshot: true,
    attachViewHierarchy: true,
  });
}

export { Sentry };
