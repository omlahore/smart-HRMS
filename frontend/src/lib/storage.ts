/**
 * Local storage via backend API (replaces Supabase storage)
 */
import { API_URL } from './api';

export async function uploadFile(
  bucket: string,
  path: string,
  file: File,
  token: string
): Promise<{ path: string; url: string }> {
  const form = new FormData();
  form.append('bucket', bucket);
  form.append('path', path);
  form.append('file', file);

  const res = await fetch(`${API_URL}/storage/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || 'Upload failed');
  }
  if (!json.url) {
    throw new Error('No URL returned from upload');
  }
  return { path: json.path, url: json.url };
}
