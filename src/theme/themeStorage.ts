import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { AppThemeMode } from "./colors";

export const THEME_STORAGE_KEY = "pulsefit.theme.preferences.v1";
const VALID_MODES = new Set<AppThemeMode>(["light", "dark", "system"]);

type StoredThemePreferences = {
  guest?: AppThemeMode;
  users: Record<string, AppThemeMode>;
};

let inMemoryPrefs: StoredThemePreferences = { users: {} };

function isValidThemeMode(value: unknown): value is AppThemeMode {
  return typeof value === "string" && VALID_MODES.has(value as AppThemeMode);
}

function parsePreferences(raw: string | null | undefined): StoredThemePreferences {
  if (!raw) return { users: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<StoredThemePreferences> | null;
    if (!parsed || typeof parsed !== "object") return { users: {} };
    const users: Record<string, AppThemeMode> = {};
    if (parsed.users && typeof parsed.users === "object") {
      for (const [key, val] of Object.entries(parsed.users)) {
        if (key && isValidThemeMode(val)) {
          users[key] = val;
        }
      }
    }
    return {
      guest: isValidThemeMode(parsed.guest) ? parsed.guest : undefined,
      users,
    };
  } catch {
    return { users: {} };
  }
}

function getWebLocalStorage(): Storage | null {
  try {
    const candidate = globalThis as typeof globalThis & { localStorage?: Storage };
    return candidate.localStorage ?? null;
  } catch {
    return null;
  }
}

export function resolveThemeUserKey(
  user: { id?: string | null; email?: string | null } | null | undefined,
): string | null {
  const id = typeof user?.id === "string" ? user.id.trim() : "";
  if (id) return `id:${id}`;
  const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  if (email) return `email:${email}`;
  return null;
}

function readWebPreferences(): StoredThemePreferences {
  const storage = getWebLocalStorage();
  if (!storage) return inMemoryPrefs;
  try {
    const parsed = parsePreferences(storage.getItem(THEME_STORAGE_KEY));
    inMemoryPrefs = parsed;
    return parsed;
  } catch {
    return inMemoryPrefs;
  }
}

function writeWebPreferences(prefs: StoredThemePreferences): void {
  inMemoryPrefs = prefs;
  const storage = getWebLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors; in-memory state still works.
  }
}

export function loadThemeModeSync(userKey: string | null): AppThemeMode | null {
  const prefs = readWebPreferences();
  if (userKey) {
    return prefs.users[userKey] ?? null;
  }
  return prefs.guest ?? null;
}

export async function loadThemeModeAsync(userKey: string | null): Promise<AppThemeMode | null> {
  if (Platform.OS === "web") {
    return loadThemeModeSync(userKey);
  }
  try {
    const raw = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    const prefs = parsePreferences(raw);
    inMemoryPrefs = prefs;
    return userKey ? (prefs.users[userKey] ?? null) : (prefs.guest ?? null);
  } catch {
    return userKey ? (inMemoryPrefs.users[userKey] ?? null) : (inMemoryPrefs.guest ?? null);
  }
}

export function saveThemeMode(userKey: string | null, mode: AppThemeMode): void {
  if (!isValidThemeMode(mode)) return;
  const current = Platform.OS === "web" ? readWebPreferences() : {
    guest: inMemoryPrefs.guest,
    users: { ...inMemoryPrefs.users },
  };
  const next: StoredThemePreferences = {
    guest: userKey ? current.guest : mode,
    users: userKey ? { ...current.users, [userKey]: mode } : { ...current.users },
  };

  if (Platform.OS === "web") {
    writeWebPreferences(next);
    return;
  }

  inMemoryPrefs = next;
  void SecureStore.setItemAsync(THEME_STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
}

export function subscribeThemeStorageSync(
  userKey: string | null,
  onExternalChange: (mode: AppThemeMode) => void,
): () => void {
  if (Platform.OS !== "web" || typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return () => undefined;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    const prefs = parsePreferences(event.newValue);
    inMemoryPrefs = prefs;
    const mode = userKey ? prefs.users[userKey] : prefs.guest;
    if (isValidThemeMode(mode)) {
      onExternalChange(mode);
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener("storage", handleStorage);
  };
}

export function resetThemeStorageForTests(): void {
  inMemoryPrefs = { users: {} };
  const storage = getWebLocalStorage();
  if (storage) {
    try {
      storage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore in restricted environments
    }
  }
}
