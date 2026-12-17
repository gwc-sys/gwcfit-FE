import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

import type { AuthResponse } from "../types/saas";

export const AUTH_WEB_SESSION_HINT_KEY = "pulsefit.auth.hint.v3";
export const AUTH_SESSION_STORAGE_KEY = "pulsefit.auth.session.v2";
const SESSION_HINT_KEY = AUTH_WEB_SESSION_HINT_KEY;
const LEGACY_SESSION_KEYS = ["pulsefit.auth.session.v2", "pulsefit.auth.session.v1"];
let storageWrites: Promise<void> = Promise.resolve();
let webInMemorySession: AuthResponse | null = null;
let webHintFallback: string | null = null;

function queueStorageWrite(write: () => Promise<void>) {
  const operation = storageWrites.then(write);
  storageWrites = operation.catch(() => undefined);
  return operation;
}

type WebStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

type WebStorageEventLike = {
  key?: string | null;
  newValue?: string | null;
};

type WebWindowLike = typeof globalThis & {
  localStorage?: WebStorage;
  addEventListener?: (type: string, listener: (event: WebStorageEventLike) => void) => void;
  removeEventListener?: (type: string, listener: (event: WebStorageEventLike) => void) => void;
};

function getWebStorage(): WebStorage | null {
  const candidate = globalThis as WebWindowLike;

  try {
    return candidate.localStorage ?? null;
  } catch {
    return null;
  }
}

function getWebItem(key: string): string | null {
  try {
    const stored = getWebStorage()?.getItem(key);
    if (typeof stored === "string") {
      if (key === SESSION_HINT_KEY) {
        webHintFallback = stored;
      }
      return stored;
    }
  } catch {
    // Storage can be unavailable in private windows or strict browser modes.
  }
  return key === SESSION_HINT_KEY ? webHintFallback : null;
}

function setWebItem(key: string, value: string) {
  if (key === SESSION_HINT_KEY) {
    webHintFallback = value;
  }
  try {
    getWebStorage()?.setItem(key, value);
  } catch {
    // Storage can be unavailable in private windows or strict browser modes.
  }
}

function removeWebItem(key: string) {
  if (key === SESSION_HINT_KEY) {
    webHintFallback = null;
  }
  try {
    getWebStorage()?.removeItem(key);
  } catch {
    // Ignore storage cleanup failures so auth hydration can always finish.
  }
}

function purgeLegacyWebTokenStorage() {
  LEGACY_SESSION_KEYS.forEach(removeWebItem);
}

export type WebSessionHint = {
  active: true;
  userId: string;
  updatedAt: number;
};

export type WebSessionChangeEvent =
  | { kind: "logged_out" }
  | { kind: "session_updated"; userId: string };

function parseWebSessionHint(serialized: string | null | undefined): WebSessionHint | null {
  if (!serialized) return null;
  try {
    const parsed = JSON.parse(serialized) as { active?: unknown; userId?: unknown; updatedAt?: unknown };
    if (parsed?.active === true && typeof parsed.userId === "string" && parsed.userId) {
      return {
        active: true,
        userId: parsed.userId,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function hasWebSessionHint(): boolean {
  if (Platform.OS !== "web") {
    return false;
  }
  purgeLegacyWebTokenStorage();
  return parseWebSessionHint(getWebItem(SESSION_HINT_KEY)) !== null;
}

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    if (typeof globalThis.atob === "function") {
      return globalThis.atob(padded);
    }
    const maybeBuffer = (globalThis as { Buffer?: { from: (val: string, enc: string) => { toString: (enc: string) => string } } }).Buffer;
    if (maybeBuffer) {
      return maybeBuffer.from(padded, "base64").toString("utf8");
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts the `exp` claim (in milliseconds) from a JWT without verifying its signature.
 * Returns null if the token is not a JWT or does not include a numeric `exp` claim.
 */
export function getJwtExpiryMs(token: string | null | undefined): number | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const decoded = decodeBase64Url(parts[1]);
  if (!decoded) return null;
  try {
    const payload = JSON.parse(decoded) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string | null | undefined, nowMs = Date.now(), clockSkewMs = 5_000): boolean {
  const expMs = getJwtExpiryMs(token);
  if (expMs === null) return false;
  return nowMs >= expMs - clockSkewMs;
}

/**
 * A session is truly expired once its refresh token's JWT `exp` has passed
 * (access tokens expire every 15m and are transparently renewed via the refresh token).
 */
export function isSessionExpired(
  session: Pick<AuthResponse, "tokens"> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!session?.tokens?.refresh_token) return true;
  return isTokenExpired(session.tokens.refresh_token, nowMs);
}

export function parseStoredSession(serialized: string | null | undefined): AuthResponse | null {
  if (!serialized) {
    return null;
  }
  try {
    const session = JSON.parse(serialized) as AuthResponse;
    if (
      !session?.user ||
      typeof session.user.id !== "string" ||
      !Array.isArray(session.user.permissions) ||
      session.user.role === "super_admin" ||
      !session.tokens ||
      typeof session.tokens.access_token !== "string" ||
      !session.tokens.access_token ||
      typeof session.tokens.refresh_token !== "string" ||
      !session.tokens.refresh_token
    ) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function loadStoredSessionStatusSync(): { session: AuthResponse | null; expired: boolean } {
  if (Platform.OS !== "web") {
    return { session: null, expired: false };
  }
  purgeLegacyWebTokenStorage();
  if (!webInMemorySession) {
    return { session: null, expired: false };
  }
  if (isSessionExpired(webInMemorySession)) {
    webInMemorySession = null;
    removeWebItem(SESSION_HINT_KEY);
    return { session: null, expired: true };
  }
  return { session: webInMemorySession, expired: false };
}

/**
 * Synchronously reads an in-memory Web session (never reads JWTs from localStorage).
 * Expired refresh-token sessions are automatically purged and rejected.
 */
export function loadStoredSessionSync(): AuthResponse | null {
  return loadStoredSessionStatusSync().session;
}

export function saveStoredSession(session: AuthResponse) {
  const serialized = JSON.stringify(session);
  if (Platform.OS === "web") {
    // Store JWTs strictly in memory on web; persist only a token-free active-session
    // hint in localStorage so reloads silently re-hydrate via the HttpOnly refresh cookie.
    webInMemorySession = session;
    purgeLegacyWebTokenStorage();
    setWebItem(
      SESSION_HINT_KEY,
      JSON.stringify({ active: true, userId: session.user.id, updatedAt: Date.now() })
    );
    return Promise.resolve();
  }
  return queueStorageWrite(async () => {
    await SecureStore.setItemAsync(AUTH_SESSION_STORAGE_KEY, serialized, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
    });
  });
}

export async function loadStoredSession() {
  if (Platform.OS === "web") {
    return loadStoredSessionSync();
  }
  await storageWrites;
  await Promise.all(LEGACY_SESSION_KEYS.map((key) => SecureStore.deleteItemAsync(key).catch(() => undefined)));

  const serialized = await SecureStore.getItemAsync(AUTH_SESSION_STORAGE_KEY);

  if (!serialized) {
    return null;
  }

  const parsed = parseStoredSession(serialized);
  if (!parsed || isSessionExpired(parsed)) {
    await clearStoredSession();
    return null;
  }
  return parsed;
}

export function clearStoredSession() {
  if (Platform.OS === "web") {
    webInMemorySession = null;
    removeWebItem(SESSION_HINT_KEY);
    purgeLegacyWebTokenStorage();
    return Promise.resolve();
  }
  return queueStorageWrite(async () => {
    await Promise.all(
      [AUTH_SESSION_STORAGE_KEY, ...LEGACY_SESSION_KEYS].map((key) => SecureStore.deleteItemAsync(key).catch(() => undefined))
    );
  });
}

/**
 * Syncs explicit logout and cross-tab login state using the token-free session hint.
 */
export function subscribeWebSessionChanges(
  onSessionChange: (event: WebSessionChangeEvent) => void
): () => void {
  if (Platform.OS !== "web") {
    return () => undefined;
  }
  const win = globalThis as WebWindowLike;
  if (typeof win.addEventListener !== "function" || typeof win.removeEventListener !== "function") {
    return () => undefined;
  }

  const listener = (event: WebStorageEventLike) => {
    if (event.key !== null && event.key !== SESSION_HINT_KEY) {
      return;
    }
    if (!event.newValue) {
      webInMemorySession = null;
      webHintFallback = null;
      onSessionChange({ kind: "logged_out" });
      return;
    }
    webHintFallback = event.newValue;
    const hint = parseWebSessionHint(event.newValue);
    if (!hint) {
      webInMemorySession = null;
      onSessionChange({ kind: "logged_out" });
      return;
    }
    onSessionChange({ kind: "session_updated", userId: hint.userId });
  };

  win.addEventListener("storage", listener);
  return () => {
    win.removeEventListener?.("storage", listener);
  };
}
