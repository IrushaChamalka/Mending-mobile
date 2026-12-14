/**
 * Web fallback for secureStorage.ts (replaces expo-secure-store with localStorage for web preview).
 */
const ACCESS_TOKEN_KEY = 'stitchflow.auth.accessToken';

let memoryToken: string | null = null;

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function readAccessToken(): Promise<string | null> {
  if (hasLocalStorage()) {
    return Promise.resolve(window.localStorage.getItem(ACCESS_TOKEN_KEY));
  }
  return Promise.resolve(memoryToken);
}

export function writeAccessToken(token: string): Promise<void> {
  if (hasLocalStorage()) {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
  } else {
    memoryToken = token;
  }
  return Promise.resolve();
}

export function deleteAccessToken(): Promise<void> {
  if (hasLocalStorage()) {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  } else {
    memoryToken = null;
  }
  return Promise.resolve();
}
