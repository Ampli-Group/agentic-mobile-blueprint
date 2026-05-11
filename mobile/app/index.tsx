import { useState } from 'react';
import { ScrollView, YStack, XStack, Text, Button, Card, Spinner } from 'tamagui';
import { usePostHog } from 'posthog-react-native';
import { supabase } from '@/lib/supabase';
import * as Sentry from '@sentry/react-native';
import { isPostHogEnabled } from '@/lib/posthog';

type TestResult = {
  message: string;
  type: 'success' | 'error' | 'warning';
};

function ResultBadge({ result }: { result: TestResult | null }) {
  if (!result) return null;

  const colors = {
    success: { bg: '$green3', border: '$green7', text: '$green11', icon: '✓' },
    error: { bg: '$red3', border: '$red7', text: '$red11', icon: '✕' },
    warning: { bg: '$yellow3', border: '$yellow7', text: '$yellow11', icon: '⚠' },
  };

  const c = colors[result.type];

  return (
    <XStack bg={c.bg} boc={c.border} bw={1} br="$3" p="$3" mt="$3" ai="flex-start" gap="$2">
      <Text col={c.text} fos="$5">{c.icon}</Text>
      <Text col={c.text} fos="$3" f={1}>{result.message}</Text>
    </XStack>
  );
}

function TestSection({ onPress, loading, label, description, result, testID }: {
  onPress: () => void;
  loading: boolean;
  label: string;
  description: string;
  result: TestResult | null;
  testID?: string;
}) {
  return (
    <YStack gap="$2" mb="$5">
      <Button size="$4" theme="active" onPress={onPress} disabled={loading} testID={testID}>
        {loading ? <Spinner /> : label}
      </Button>
      <Text col="$gray10" fos="$2" ta="center">{description}</Text>
      <ResultBadge result={result} />
    </YStack>
  );
}

function HomeContent({ disabledPostHog }: { disabledPostHog?: boolean }) {
  // Only call usePostHog if it's not disabled to avoid the context error
  const posthog = disabledPostHog ? null : usePostHog();
  const [supabaseResult, setSupabaseResult] = useState<TestResult | null>(null);
  const [sentryResult, setSentryResult] = useState<TestResult | null>(null);
  const [posthogResult, setPosthogResult] = useState<TestResult | null>(null);
  const [langfuseResult, setLangfuseResult] = useState<TestResult | null>(null);
  const [loading, setLoading] = useState('');

  const testSupabase = async () => {
    setLoading('supabase');
    setSupabaseResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('hello', { body: { name: 'Mobile App' } });
      if (error) throw error;
      setSupabaseResult({ message: data.message || 'Supabase Edge Functions working!', type: 'success' });
    } catch (err: any) {
      setSupabaseResult({ message: err.message || 'Failed to call Supabase function', type: 'error' });
    } finally {
      setLoading('');
    }
  };

  const testSentry = () => {
    setLoading('sentry');
    setSentryResult(null);
    if (!process.env.EXPO_PUBLIC_SENTRY_DSN) {
      setSentryResult({ message: 'Sentry not configured. Set EXPO_PUBLIC_SENTRY_DSN', type: 'warning' });
      setLoading('');
      return;
    }
    try {
      Sentry.captureMessage('Test message from mobile', 'info');
      setSentryResult({ message: 'Test event sent to Sentry!', type: 'success' });
    } catch (err: any) {
      setSentryResult({ message: err.message || 'Failed', type: 'error' });
    } finally {
      setLoading('');
    }
  };

  const testPostHog = () => {
    setLoading('posthog');
    setPosthogResult(null);
    if (disabledPostHog || !isPostHogEnabled) {
      setPosthogResult({ message: 'PostHog not configured. Set EXPO_PUBLIC_POSTHOG_KEY', type: 'warning' });
      setLoading('');
      return;
    }
    try {
      posthog?.capture('test_event', { source: 'mobile', timestamp: new Date().toISOString() });
      setPosthogResult({ message: 'Test event sent to PostHog!', type: 'success' });
    } catch (err: any) {
      setPosthogResult({ message: err.message || 'Failed', type: 'error' });
    } finally {
      setLoading('');
    }
  };

  const testLangfuse = async () => {
    setLoading('langfuse');
    setLangfuseResult(null);
    const missing = [];
    if (!process.env.EXPO_PUBLIC_OPENAI_API_KEY) missing.push('OPENAI_API_KEY');
    if (!process.env.EXPO_PUBLIC_LANGFUSE_PUBLIC_KEY) missing.push('LANGFUSE_PUBLIC_KEY');
    if (!process.env.EXPO_PUBLIC_LANGFUSE_SECRET_KEY) missing.push('LANGFUSE_SECRET_KEY');
    if (missing.length > 0) {
      setLangfuseResult({ message: `Set EXPO_PUBLIC_${missing.join(', EXPO_PUBLIC_')}`, type: 'warning' });
      setLoading('');
      return;
    }
    try {
      const { error } = await supabase.functions.invoke('hello', { body: { test: 'langfuse' } });
      if (error) throw error;
      setLangfuseResult({ message: 'Langfuse + OpenAI working!', type: 'success' });
    } catch (err: any) {
      setLangfuseResult({ message: err.message || 'Failed', type: 'error' });
    } finally {
      setLoading('');
    }
  };

  return (
    <ScrollView bg="$background" contentContainerStyle={{ flexGrow: 1 }}>
      <YStack p="$5" pt="$8" ai="center" f={1}>
        <YStack ai="center" mb="$6">
          <Text fos="$9" fow="bold" col="$blue10">🚀 Hello World</Text>
          <Text fos="$5" col="$gray10" mt="$2">React Native + Expo + Tamagui</Text>
        </YStack>

        <Card bg="$background" br="$5" p="$5" w="100%" elevate bordered>
          <Text fos="$6" fow="bold" ta="center" mb="$5">Integration Tests</Text>

          <TestSection onPress={testSupabase} loading={loading === 'supabase'} label="Test Supabase"
            description="Database, Auth, Storage, Edge Functions" result={supabaseResult} testID="home-supabase-test" />

          <TestSection onPress={testSentry} loading={loading === 'sentry'} label="Test Sentry"
            description="Error tracking and performance" result={sentryResult} />

          <TestSection onPress={testPostHog} loading={loading === 'posthog'} label="Test PostHog"
            description="Analytics, feature flags, session replay" result={posthogResult} />

          <TestSection onPress={testLangfuse} loading={loading === 'langfuse'} label="Test Langfuse"
            description="LLM observability and cost tracking" result={langfuseResult} />
        </Card>
      </YStack>
    </ScrollView>
  );
}

export default function Home() {
  return <HomeContent disabledPostHog={!isPostHogEnabled} />;
}
