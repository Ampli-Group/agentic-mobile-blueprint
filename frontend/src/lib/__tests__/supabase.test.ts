import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('supabase client', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it('returns a mock client that errors when env vars are missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');

    const { supabase } = await import('../supabase');
    const { error } = await supabase.functions.invoke('test');

    expect(error).toBeDefined();
    expect(error?.message).toContain('Supabase not configured');
  });

  it('creates a real client when env vars are set', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'test-key');

    const { supabase } = await import('../supabase');

    expect(supabase).toBeDefined();
    expect(supabase.functions).toBeDefined();
    expect(supabase.auth).toBeDefined();
  });
});
