import { djangoAccessToken } from '../djangoApiService';

const API_BASE = (process.env.REACT_APP_ANIXI_API_URL || '').replace(/\/$/, '');

export async function facilityRequest<T>(practiceId: string, path: string, init?: RequestInit): Promise<T> {
  const token = await djangoAccessToken();
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('X-Client', 'doctor-web');
  if (init?.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${API_BASE}/api/v1/facility/${practiceId}${path}`, { ...init, headers });
  const type = res.headers.get('content-type') || '';
  if (type.includes('pdf') || type.includes('csv') || type.includes('text/plain')) {
    if (!res.ok) throw new Error('Download failed');
    return res.blob() as Promise<T>;
  }
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json.error || 'Request failed');
  return json.data as T;
}
