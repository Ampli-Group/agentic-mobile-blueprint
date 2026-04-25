import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const ADMIN_PREFIX = '/admin';
const LOGIN_PATH = '/admin/login';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith(ADMIN_PREFIX)) {
    return NextResponse.next();
  }

  if (pathname === LOGIN_PATH) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return redirectToLogin(request, 'Supabase not configured');
  }

  const accessToken = request.cookies.get('sb-access-token')?.value;
  const refreshToken = request.cookies.get('sb-refresh-token')?.value;

  if (!accessToken) {
    return redirectToLogin(request);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    if (refreshToken) {
      const { data: refreshData } = await supabase.auth.refreshSession({
        refresh_token: refreshToken,
      });

      if (refreshData.session && refreshData.user) {
        const isAdmin = await checkIsAdmin(supabaseUrl, serviceRoleKey, refreshData.user.id);
        if (!isAdmin) {
          return redirectToLogin(request, 'unauthorized');
        }

        const response = NextResponse.next();
        response.cookies.set('sb-access-token', refreshData.session.access_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: refreshData.session.expires_in,
        });
        response.cookies.set('sb-refresh-token', refreshData.session.refresh_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 60 * 60 * 24 * 30,
        });
        return response;
      }
    }
    return redirectToLogin(request);
  }

  const isAdmin = await checkIsAdmin(supabaseUrl, serviceRoleKey, user.id);
  if (!isAdmin) {
    return redirectToLogin(request, 'unauthorized');
  }

  return NextResponse.next();
}

/**
 * Requires a `profiles` table with an `is_admin` boolean column.
 * Add the column: ALTER TABLE public.profiles ADD COLUMN is_admin boolean NOT NULL DEFAULT false;
 */
async function checkIsAdmin(supabaseUrl: string, serviceRoleKey: string, userId: string): Promise<boolean> {
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data } = await adminClient
    .from('profiles')
    .select('is_admin')
    .eq('id', userId)
    .single();

  return data?.is_admin === true;
}

function redirectToLogin(request: NextRequest, reason?: string) {
  const url = request.nextUrl.clone();
  url.pathname = LOGIN_PATH;
  if (reason) url.searchParams.set('error', reason);
  const response = NextResponse.redirect(url);
  response.cookies.delete('sb-access-token');
  response.cookies.delete('sb-refresh-token');
  return response;
}

export const config = {
  matcher: ['/admin/:path*'],
};
