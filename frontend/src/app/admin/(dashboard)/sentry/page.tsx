import { listIssues, getIssueUrl, type SentryIssue } from '@/lib/sentry-api';

export default async function SentryPage() {
  const { data: issues, error } = await listIssues('is:unresolved');

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-deep mb-6">Sentry Issues</h1>

      {error ? (
        <div className="p-4 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm">{error}</div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="text-left px-4 py-3 font-medium text-gray-600">Issue</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Level</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Events</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Users</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {(!issues || issues.length === 0) ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                    No unresolved issues.
                  </td>
                </tr>
              ) : (
                issues.map((issue: SentryIssue) => (
                  <tr key={issue.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <a
                        href={getIssueUrl(issue.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 hover:underline font-medium"
                      >
                        {issue.title}
                      </a>
                      <p className="text-xs text-gray-500 mt-0.5">{issue.culprit}</p>
                    </td>
                    <td className="px-4 py-3">
                      <LevelBadge level={issue.level} />
                    </td>
                    <td className="px-4 py-3 text-right text-gray-700 tabular-nums">{issue.count}</td>
                    <td className="px-4 py-3 text-right text-gray-700 tabular-nums">{issue.userCount}</td>
                    <td className="px-4 py-3 text-gray-500">{timeAgo(issue.lastSeen)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-6 text-sm text-gray-500">
        Fetched directly from the Sentry API. Filter by user via <code className="px-1 py-0.5 bg-gray-100 rounded text-xs">user.id:UUID</code> in
        your user detail page.
      </p>
    </div>
  );
}

function LevelBadge({ level }: { level: string }) {
  const colors: Record<string, string> = {
    error: 'bg-red-100 text-red-700',
    warning: 'bg-amber-100 text-amber-700',
    info: 'bg-blue-100 text-blue-700',
    fatal: 'bg-red-200 text-red-800',
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colors[level] ?? 'bg-gray-100 text-gray-700'}`}>
      {level}
    </span>
  );
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
