import Link from 'next/link';

const navItems = [
  { label: 'Users', href: '/admin/users' },
  { label: 'Sentry', href: '/admin/sentry' },
  { label: 'PostHog', href: '/admin/posthog' },
  { label: 'Langfuse', href: '/admin/langfuse' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream flex">
      <aside className="w-56 bg-slate-deep flex flex-col">
        <div className="p-4 border-b border-white/10">
          <Link href="/admin" className="text-lg font-bold text-white">
            Admin
          </Link>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block px-3 py-2 text-sm font-medium text-gray-300 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10">
          <form action="/admin/logout" method="POST">
            <button
              type="submit"
              className="w-full px-3 py-2 text-sm font-medium text-gray-400 rounded-lg hover:bg-white/10 hover:text-white transition-colors text-left"
            >
              Sign Out
            </button>
          </form>
        </div>
      </aside>
      <main className="flex-1 p-8">{children}</main>
    </div>
  );
}
