const getConfig = () => ({
  authToken: process.env.SENTRY_AUTH_TOKEN ?? '',
  org: process.env.NEXT_PUBLIC_SENTRY_ORG ?? '',
  project: process.env.NEXT_PUBLIC_SENTRY_PROJECT ?? '',
  baseUrl: 'https://sentry.io/api/0',
});

export type SentryIssue = {
  id: string;
  title: string;
  culprit: string;
  shortId: string;
  count: string;
  userCount: number;
  firstSeen: string;
  lastSeen: string;
  level: string;
  status: string;
  permalink: string;
  metadata: { type?: string; value?: string };
};

async function sentryFetch<T>(path: string): Promise<{ data: T | null; error: string | null }> {
  const { authToken, baseUrl } = getConfig();
  if (!authToken) return { data: null, error: 'SENTRY_AUTH_TOKEN is not configured' };

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${authToken}` },
      next: { revalidate: 60 },
    });
    if (!res.ok) return { data: null, error: `Sentry API ${res.status}: ${res.statusText}` };
    return { data: await res.json(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : 'Sentry API request failed' };
  }
}

export async function listIssues(query?: string) {
  const { org, project } = getConfig();
  if (!org || !project) return { data: null, error: 'NEXT_PUBLIC_SENTRY_ORG and NEXT_PUBLIC_SENTRY_PROJECT are required' };
  const q = query ? `&query=${encodeURIComponent(query)}` : '';
  return sentryFetch<SentryIssue[]>(`/projects/${org}/${project}/issues/?sort=date${q}`);
}

export function getIssueUrl(issueId: string) {
  const { org } = getConfig();
  return `https://${org}.sentry.io/issues/${issueId}/`;
}
