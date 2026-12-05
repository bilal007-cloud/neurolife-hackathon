import { Platform } from 'react-native';

import { useSession } from './store';
import type { AskResult, Lang, Me, Meta, ReportCard, ReportDetail, TrendSeries, Usage } from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function base() {
  return useSession.getState().apiUrl;
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers as Record<string, string>) };
  const token = useSession.getState().token;
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(base() + path, { ...init, headers });
  } catch {
    throw new ApiError(0, `Can't reach the NeuroLife server at ${base()}. Is it running?`);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail ?? j);
    } catch {
      /* not JSON */
    }
    if (res.status === 401 && auth) useSession.getState().signOut();
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export type PickedFile = { uri: string; name: string; mimeType?: string | null; file?: File | null };

export const api = {
  meta: () => request<Meta>('/v1/meta', {}, false),
  createDevice: (body: { display_name?: string | null; language: Lang; consent_processing: boolean }) =>
    request<{ token: string; user: Me }>('/v1/auth/device', { method: 'POST', body: JSON.stringify(body) }, false),
  register: (body: { email: string; password: string; display_name?: string | null; language: Lang; consent_processing: boolean }) =>
    request<{ token: string; user: Me }>('/v1/auth/register', { method: 'POST', body: JSON.stringify(body) }, false),
  login: (email: string, password: string) =>
    request<{ token: string; user: Me }>('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false),
  upgrade: (email: string, password: string) =>
    request<Me>('/v1/auth/upgrade', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<{ ok: boolean }>('/v1/auth/logout', { method: 'POST' }),
  usage: () => request<Usage>('/v1/usage'),
  exportData: () => request<Record<string, unknown>>('/v1/me/export'),
  fileUrl: (id: string) =>
    `${base()}/v1/reports/${id}/file?token=${encodeURIComponent(useSession.getState().token ?? '')}`,
  seedDemo: (language: Lang) =>
    request<{ token: string; personas: { key: string; name: string; role: string; token: string }[] }>(
      '/v1/demo/seed', { method: 'POST', body: JSON.stringify({ language, tz: -new Date().getTimezoneOffset() }) }, false),
  me: () => request<Me>('/v1/me'),
  updateMe: (patch: Partial<Pick<Me, 'display_name' | 'language' | 'consent_processing'>>) =>
    request<Me>('/v1/me', { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteMe: () => request<{ deleted: boolean }>('/v1/me', { method: 'DELETE' }),
  reports: () => request<ReportCard[]>('/v1/reports'),
  report: (id: string, lang: Lang) => request<ReportDetail>(`/v1/reports/${id}?lang=${lang}`),
  deleteReport: (id: string) => request<{ deleted: boolean }>(`/v1/reports/${id}`, { method: 'DELETE' }),
  confirmValue: (id: string, key: string, value: number) =>
    request(`/v1/reports/${id}/values/${key}`, { method: 'PATCH', body: JSON.stringify({ value }) }),
  trends: () => request<TrendSeries[]>('/v1/trends'),
  ask: (question: string, lang: Lang) =>
    request<AskResult>('/v1/ask', { method: 'POST', body: JSON.stringify({ question, lang }) }),
  prepSheetUrl: (id: string, lang: Lang) =>
    `${base()}/v1/reports/${id}/prep-sheet?lang=${lang}&token=${encodeURIComponent(useSession.getState().token ?? '')}`,
  prepSheetHtml: async (id: string, lang: Lang) => {
    const res = await fetch(api.prepSheetUrl(id, lang));
    if (!res.ok) throw new ApiError(res.status, 'Could not load the prep sheet');
    return res.text();
  },
  upload: async (file: PickedFile, lang: Lang) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = file.file ?? (await (await fetch(file.uri)).blob());
      form.append('file', blob, file.name);
    } else {
      // React Native's FormData accepts { uri, name, type }
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as never);
    }
    form.append('lang', lang);
    return request<ReportCard>('/v1/reports', { method: 'POST', body: form });
  },
};
