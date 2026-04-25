import { createAdminClient } from '@/lib/supabase-admin';

export default async function UsersPage() {
  let users: Array<{
    id: string;
    email?: string;
    created_at: string;
    last_sign_in_at?: string;
  }> = [];
  let error: string | null = null;

  try {
    const admin = createAdminClient();
    const { data, error: listError } = await admin.auth.admin.listUsers();
    if (listError) throw listError;
    users = data.users;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to load users';
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-deep mb-6">Users</h1>

      {error ? (
        <div className="p-4 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm">
          {error}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">ID</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Created</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Last Sign In</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                    No users found. Users will appear here once they sign up.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-900">{user.email ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-500 font-mono text-xs">{user.id}</td>
                    <td className="px-4 py-3 text-gray-500">
                      {new Date(user.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {user.last_sign_in_at
                        ? new Date(user.last_sign_in_at).toLocaleDateString()
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-6 text-sm text-gray-500">
        This page lists all users from Supabase Auth using the service role key.
        Extend it by joining with your application&apos;s profiles table for additional fields.
      </p>
    </div>
  );
}
