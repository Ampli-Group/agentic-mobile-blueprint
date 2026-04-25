import PostHogSessionReplayNative from 'posthog-react-native-session-replay';

export const posthogApiKey = process.env.EXPO_PUBLIC_POSTHOG_KEY || '';
export const posthogHost = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com';

export const isPostHogEnabled = !!posthogApiKey;

if (!posthogApiKey) {
  console.warn('⚠️ EXPO_PUBLIC_POSTHOG_KEY not set - PostHog analytics disabled');
}

export const posthogOptions = {
  host: posthogHost,
  disabled: !isPostHogEnabled,
  captureNativeAppLifecycleEvents: true,
  enableSessionReplay: true,
  sessionReplayConfig: {
    maskAllTextInputs: true,
    maskAllImages: true,
    captureLog: true,
    captureNetworkTelemetry: true,
    throttleDelayMs: 1000,
  },
  PostHogSessionReplayNative,
};
