const getConfig = () => ({
  publicKey: process.env.LANGFUSE_PUBLIC_KEY ?? '',
  secretKey: process.env.LANGFUSE_SECRET_KEY ?? '',
  host: process.env.LANGFUSE_HOST ?? 'https://cloud.langfuse.com',
});

export type LangfuseTrace = {
  id: string;
  name: string;
  userId: string | null;
  sessionId: string | null;
  input: unknown;
  output: unknown;
  timestamp: string;
  latency: number | null;
  totalCost: number;
  tags: string[];
  observations: string[];
};

export type LangfuseGeneration = {
  id: string;
  traceId: string;
  name: string;
  model: string | null;
  modelParameters: Record<string, unknown>;
  input: unknown;
  output: unknown;
  usage: {
    input: number;
    output: number;
    total: number;
    inputCost: number;
    outputCost: number;
    totalCost: number;
  } | null;
  startTime: string;
  completionStartTime: string | null;
  endTime: string | null;
  latency: number | null;
  totalCost: number;
};

async function langfuseFetch<T>(path: string): Promise<{ data: T | null; error: string | null }> {
  const { publicKey, secretKey, host } = getConfig();
  if (!publicKey || !secretKey) return { data: null, error: 'LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are required' };

  const auth = Buffer.from(`${publicKey}:${secretKey}`).toString('base64');
  try {
    const res = await fetch(`${host}${path}`, {
      headers: { Authorization: `Basic ${auth}` },
      next: { revalidate: 60 },
    });
    if (!res.ok) return { data: null, error: `Langfuse API ${res.status}: ${res.statusText}` };
    return { data: await res.json(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : 'Langfuse API request failed' };
  }
}

export async function listTraces(userId?: string) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}&limit=50` : '?limit=50';
  return langfuseFetch<{ data: LangfuseTrace[] }>(`/api/public/traces${q}`);
}

export async function listGenerations(opts?: { traceId?: string; limit?: number }) {
  const params = new URLSearchParams();
  if (opts?.traceId) params.set('traceId', opts.traceId);
  params.set('limit', String(opts?.limit ?? 50));
  return langfuseFetch<{ data: LangfuseGeneration[] }>(`/api/public/observations?type=GENERATION&${params}`);
}

export function getTraceUrl(traceId: string) {
  const { host } = getConfig();
  return `${host}/trace/${traceId}`;
}
