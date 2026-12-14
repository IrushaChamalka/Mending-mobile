/**
 * Web fallback for photoFiles.ts (replaces expo-file-system with an in-memory URI map).
 */
const storedPhotos = new Map<string, string>();

export function queuedPhotoUri(name: string): string {
  return storedPhotos.get(name) ?? '';
}

export function saveQueuedPhoto(sourceUri: string, submissionId: string): Promise<string> {
  const name = `${submissionId}.jpg`;
  storedPhotos.set(name, sourceUri);
  return Promise.resolve(name);
}

export function queuedPhotoExists(name: string): boolean {
  return storedPhotos.has(name);
}

export function deleteQueuedPhoto(name: string): void {
  const uri = storedPhotos.get(name);
  storedPhotos.delete(name);
  if (uri) deleteFile(uri);
}

export function deleteFile(uri: string): void {
  if (uri.startsWith('blob:') && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(uri);
    } catch {
      // Ignore revoke errors.
    }
  }
}

export function deleteUnqueuedPhotos(keep: ReadonlySet<string>): void {
  for (const name of storedPhotos.keys()) {
    if (!keep.has(name)) deleteQueuedPhoto(name);
  }
}

export function isCapturedPhotoUri(uri: string): boolean {
  return uri.startsWith('blob:') || uri.startsWith('data:image/');
}
