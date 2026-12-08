import { env } from '@/shared/config/env';

/** scheme, host[:port], then the rest (path, query, fragment). */
const ABSOLUTE_URL = /^([a-z][a-z\d+.-]*:)\/\/([^/?#]*)(.*)$/i;
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);
/** Where the backend serves files when STORAGE_DRIVER=local (backend storage.config.ts). */
const LOCAL_UPLOADS_PREFIX = '/uploads/';

function originOf(apiUrl: string): string {
  const match = ABSOLUTE_URL.exec(apiUrl);
  return match ? `${match[1]}//${match[2]}` : apiUrl;
}

/**
 * A photo URL from the backend, made loadable on the phone (API_CONTRACT §6.1). With
 * STORAGE_DRIVER=local the backend serves uploads under /uploads and builds their URLs from
 * LOCAL_STORAGE_BASE_URL, falling back to http://localhost:3000, which a phone cannot reach. A
 * relative path, or an /uploads URL on a loopback host, is moved to the API's origin. S3 URLs and
 * data: URIs pass through unchanged. Blank values become null.
 */
export function resolveMediaUrl(
  url: string | null | undefined,
  apiUrl: string = env.apiUrl,
): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return `${originOf(apiUrl)}${trimmed}`;
  const match = ABSOLUTE_URL.exec(trimmed);
  const host = match?.[2]?.replace(/:\d+$/, '').toLowerCase();
  const rest = match?.[3] ?? '';
  if (host !== undefined && LOOPBACK_HOSTS.has(host) && rest.startsWith(LOCAL_UPLOADS_PREFIX)) {
    return `${originOf(apiUrl)}${rest}`;
  }
  return trimmed;
}
