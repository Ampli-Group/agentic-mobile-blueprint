import { useEffect } from 'react';
import { Stack, usePathname, useSegments } from 'expo-router';
import { TamaguiProvider } from 'tamagui';
import { StatusBar } from 'expo-status-bar';
import { PostHogProvider, usePostHog } from 'posthog-react-native';
import config from '../tamagui.config';
import { posthogApiKey, posthogOptions, isPostHogEnabled } from '@/lib/posthog';

// Component to track screen views
function ScreenTracker() {
  const pathname = usePathname();
  const segments = useSegments();
  const posthog = usePostHog();

  useEffect(() => {
    if (posthog && pathname && isPostHogEnabled) {
      // Track screen view
      posthog.screen(pathname, {
        segments: segments.join('/'),
      });
    }
  }, [pathname, segments, posthog]);

  return null;
}

export default function RootLayout() {
  const appContent = (
    <TamaguiProvider config={config} defaultTheme="dark">
      <StatusBar style="light" />
      {isPostHogEnabled && <ScreenTracker />}
      <Stack screenOptions={{ headerShown: false }} />
    </TamaguiProvider>
  );

  if (!isPostHogEnabled) {
    return appContent;
  }

  return (
    <PostHogProvider apiKey={posthogApiKey} options={posthogOptions}>
      {appContent}
    </PostHogProvider>
  );
}
