/** Query parameters that make an S3 / Cloudflare R2 URL a pre-signed one (SigV4). */
const SIGNATURE_PARAM = /[?&]X-Amz-Signature=/i;

/**
 * The image cache key for a photo URL. Backend dev keeps its bucket private and answers every
 * photo with a pre-signed link that expires after about an hour, signed anew on each response.
 * Keying the cache by the object's address (the URL without its query) keeps a cached photo across
 * re-signs, and still shows it once the link in a cached task list has expired. Other URLs are
 * their own key.
 */
export function mediaCacheKey(url: string): string {
  if (!SIGNATURE_PARAM.test(url)) return url;
  const queryStart = url.indexOf('?');
  return queryStart === -1 ? url : url.slice(0, queryStart);
}
