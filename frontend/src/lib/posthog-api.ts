const getConfig = () => ({
  apiKey: process.env.POSTHOG_PERSONAL_API_KEY ?? '',
  host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
  projectId: process.env.NEXT_PUBLIC_POSTHOG_PROJECT_ID ?? '',
});

export type PostHogRecording = {
  id: string;
  distinct_id: string;
  viewed: boolean;
  recording_duration: number;
  active_seconds: number;
  start_time: string;
  end_time: string;
  click_count: number;
  keypress_count: number;
  start_url: string;
};

async function posthogFetch<T>(path: string): Promise<{ data: T | null; error: string | null }> {
  const { apiKey, host } = getConfig();
  if (!apiKey) return { data: null, error: 'POSTHOG_PERSONAL_API_KEY is not configured' };

  try {
    const res = await fetch(`${host}${path}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { data: null, error: `PostHog API ${res.status}: ${res.statusText}${body ? ` - ${body.slice(0, 200)}` : ''}` };
    }
    return { data: await res.json(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : 'PostHog API request failed' };
  }
}

export async function listRecordings() {
  const { projectId } = getConfig();
  if (!projectId) return { data: null, error: 'NEXT_PUBLIC_POSTHOG_PROJECT_ID is required' };
  return posthogFetch<{ results: PostHogRecording[] }>(
    `/api/projects/${projectId}/session_recordings/?limit=20`
  );
}

export function getRecordingUrl(recordingId: string) {
  const { host, projectId } = getConfig();
  return `${host}/project/${projectId}/replay/${recordingId}`;
}

export function getPersonUrl(distinctId: string) {
  const { host, projectId } = getConfig();
  return `${host}/project/${projectId}/person/${distinctId}`;
}
