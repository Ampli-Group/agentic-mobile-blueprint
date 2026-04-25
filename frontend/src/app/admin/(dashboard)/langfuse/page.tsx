import { listTraces, getTraceUrl, type LangfuseTrace } from '@/lib/langfuse-api';

export default async function LangfusePage() {
  const { data, error } = await listTraces();

  const traces = data?.data ?? [];
  const totalCost = traces.reduce((sum: number, t: LangfuseTrace) => sum + (t.totalCost ?? 0), 0);

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-deep mb-6">Langfuse Traces</h1>

      {error ? (
        <div className="p-4 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm">{error}</div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <StatCard label="Traces" value={String(traces.length)} />
            <StatCard label="Total Cost" value={`$${totalCost.toFixed(4)}`} />
            <StatCard
              label="Unique Users"
              value={String(new Set(traces.map((t: LangfuseTrace) => t.userId).filter(Boolean)).size)}
            />
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Trace</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">User</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Session</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600">Cost</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600">Latency</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Time</th>
                </tr>
              </thead>
              <tbody>
                {traces.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      No traces found.
                    </td>
                  </tr>
                ) : (
                  traces.map((trace: LangfuseTrace) => (
                    <tr key={trace.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <a
                          href={getTraceUrl(trace.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-600 hover:underline font-medium"
                        >
                          {trace.name}
                        </a>
                        {trace.tags.length > 0 && (
                          <div className="flex gap-1 mt-1">
                            {trace.tags.map((tag) => (
                              <span key={tag} className="text-xs px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-700 font-mono text-xs">
                        {trace.userId ? `${trace.userId.slice(0, 8)}...` : '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                        {trace.sessionId ? `${trace.sessionId.slice(0, 8)}...` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 tabular-nums">
                        ${(trace.totalCost ?? 0).toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 tabular-nums">
                        {trace.latency != null ? `${(trace.latency / 1000).toFixed(1)}s` : '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-500">{timeAgo(trace.timestamp)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="mt-6 text-sm text-gray-500">
        Fetched directly from the Langfuse API. Filter by user or session to see per-user / per-listing costs.
      </p>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-slate-deep mt-1">{value}</p>
    </div>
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
