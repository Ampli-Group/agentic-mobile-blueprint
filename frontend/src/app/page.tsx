'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import * as Sentry from '@sentry/nextjs';
import posthog from 'posthog-js';

type TestResult = {
  message: string;
  type: 'success' | 'error' | 'warning';
};

type TestButtonProps = {
  onClick: () => void;
  loading: boolean;
  label: string;
  description: string;
  result: TestResult | null;
};

function TestButton({ onClick, loading, label, description, result }: TestButtonProps) {
  return (
    <div className="space-y-2">
      <button
        onClick={onClick}
        disabled={loading}
        className="w-full py-3 px-6 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
      >
        {loading ? (
          <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        ) : (
          label
        )}
      </button>
      <p className="text-sm text-gray-500">{description}</p>
      {result && (
        <div
          className={`p-3 rounded-lg text-sm ${
            result.type === 'success'
              ? 'bg-green-50 text-green-700 border border-green-200'
              : result.type === 'error'
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-yellow-50 text-yellow-700 border border-yellow-200'
          }`}
        >
          {result.message}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [supabaseResult, setSupabaseResult] = useState<TestResult | null>(null);
  const [sentryResult, setSentryResult] = useState<TestResult | null>(null);
  const [posthogResult, setPosthogResult] = useState<TestResult | null>(null);
  const [langfuseResult, setLangfuseResult] = useState<TestResult | null>(null);
  const [loading, setLoading] = useState<string>('');

  const testSupabase = async () => {
    setLoading('supabase');
    setSupabaseResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('hello', {
        body: { name: 'Web App' },
      });
      if (error) throw error;
      setSupabaseResult({
        message: data.message || 'Supabase Edge Functions working!',
        type: 'success',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to call Supabase function';
      setSupabaseResult({ message, type: 'error' });
    } finally {
      setLoading('');
    }
  };

  const testSentry = () => {
    setLoading('sentry');
    setSentryResult(null);
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (!dsn) {
      setSentryResult({
        message: 'Sentry not configured. Set NEXT_PUBLIC_SENTRY_DSN in .env.local',
        type: 'warning',
      });
      setLoading('');
      return;
    }
    try {
      Sentry.captureMessage('Test message from frontend', 'info');
      setSentryResult({
        message: 'Test event sent to Sentry successfully!',
        type: 'success',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send event to Sentry';
      setSentryResult({ message, type: 'error' });
    } finally {
      setLoading('');
    }
  };

  const testPostHog = () => {
    setLoading('posthog');
    setPosthogResult(null);
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) {
      setPosthogResult({
        message: 'PostHog not configured. Set NEXT_PUBLIC_POSTHOG_KEY in .env.local',
        type: 'warning',
      });
      setLoading('');
      return;
    }
    try {
      posthog.capture('test_event', {
        source: 'frontend',
        timestamp: new Date().toISOString(),
      });
      setPosthogResult({
        message: 'Test event sent to PostHog successfully!',
        type: 'success',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send event to PostHog';
      setPosthogResult({ message, type: 'error' });
    } finally {
      setLoading('');
    }
  };

  const testLangfuse = async () => {
    setLoading('langfuse');
    setLangfuseResult(null);
    const openaiKey = process.env.NEXT_PUBLIC_OPENAI_API_KEY;
    const langfusePublicKey = process.env.NEXT_PUBLIC_LANGFUSE_PUBLIC_KEY;
    const langfuseSecretKey = process.env.NEXT_PUBLIC_LANGFUSE_SECRET_KEY;

    const missing = [];
    if (!openaiKey) missing.push('NEXT_PUBLIC_OPENAI_API_KEY');
    if (!langfusePublicKey) missing.push('NEXT_PUBLIC_LANGFUSE_PUBLIC_KEY');
    if (!langfuseSecretKey) missing.push('NEXT_PUBLIC_LANGFUSE_SECRET_KEY');

    if (missing.length > 0) {
      setLangfuseResult({
        message: `Langfuse not configured. Set ${missing.join(', ')} in .env.local`,
        type: 'warning',
      });
      setLoading('');
      return;
    }
    try {
      const { error } = await supabase.functions.invoke('hello', {
        body: { test: 'langfuse' },
      });
      if (error) throw error;
      setLangfuseResult({
        message: 'Langfuse + OpenAI integration working! (Check Langfuse dashboard)',
        type: 'success',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to test Langfuse integration';
      setLangfuseResult({ message, type: 'error' });
    } finally {
      setLoading('');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4">
      <div className="max-w-md mx-auto space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Hello World</h1>
          <p className="text-gray-600">Next.js + Tailwind CSS</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-center mb-6">Integration Tests</h2>
          <div className="space-y-6">
            <TestButton
              onClick={testSupabase}
              loading={loading === 'supabase'}
              label="Test Supabase"
              description="Backend-as-a-Service: Database, Auth, Storage, Edge Functions"
              result={supabaseResult}
            />
            <TestButton
              onClick={testSentry}
              loading={loading === 'sentry'}
              label="Test Sentry"
              description="Error tracking and performance monitoring"
              result={sentryResult}
            />
            <TestButton
              onClick={testPostHog}
              loading={loading === 'posthog'}
              label="Test PostHog"
              description="Product analytics, feature flags, and session replay"
              result={posthogResult}
            />
            <TestButton
              onClick={testLangfuse}
              loading={loading === 'langfuse'}
              label="Test Langfuse"
              description="LLM observability: Track AI model usage, costs, and performance"
              result={langfuseResult}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
