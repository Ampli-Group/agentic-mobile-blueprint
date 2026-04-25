import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

function createSupabaseClient(): SupabaseClient {
  if (!supabaseUrl || !supabasePublishableKey) {
    // Return a mock client that logs errors when used
    return {
      functions: {
        invoke: async () => ({
          data: null,
          error: new Error('Supabase not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
        }),
      },
    } as unknown as SupabaseClient;
  }
  return createClient(supabaseUrl, supabasePublishableKey);
}

export const supabase = createSupabaseClient();
