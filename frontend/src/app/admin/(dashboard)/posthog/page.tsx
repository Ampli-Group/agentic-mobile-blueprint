import { listRecordings, getRecordingUrl, type PostHogRecording } from '@/lib/posthog-api';

export default async function PostHogPage() {
  const { data, error } = await listRecordings();

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-deep mb-6">PostHog Session Replays</h1>

      {error ? (
        <div className="p-4 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm">{error}</div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="text-left px-4 py-3 font-medium text-gray-600">Session</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">User</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Duration</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Clicks</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Start URL</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Started</th>
              </tr>
            </thead>
            <tbody>
              {(!data?.results || data.results.length === 0) ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    No session recordings found.
                  </td>
                </tr>
              ) : (
                data.results.map((rec: PostHogRecording) => (
                  <tr key={rec.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <a
                        href={getRecordingUrl(rec.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 hover:underline font-mono text-xs"
                      >
                        {rec.id.slice(0, 8)}...
                      </a>
                    </td>
                    <td className="px-4 py-3 text-gray-700 font-mono text-xs">
                      {rec.distinct_id.slice(0, 8)}...
                    </td>
                    <td className="px-4 py-3 text-right text-gray-700 tabular-nums">
                      {formatDuration(rec.recording_duration)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-700 tabular-nums">{rec.click_count}</td>
                    <td className="px-4 py-3 text-gray-500 truncate max-w-[200px]" title={rec.start_url}>
                      {rec.start_url ? new URL(rec.start_url).pathname : '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{timeAgo(rec.start_time)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-6 text-sm text-gray-500">
        Fetched directly from the PostHog API. Filter by user in the user detail page.
      </p>
    </div>
  );
}

function formatDuration(seconds: number) {
  if (!seconds) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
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
