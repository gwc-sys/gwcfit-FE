import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const STORAGE_KEY = "pulsefit_attendance_device_id_v1";
const READER_ID_STORAGE_KEY = "pulsefit_attendance_reader_id_v1";

let cachedDeviceId: string | null = null;
let cachedReaderId: string | null | undefined = undefined;

function createUuidV4(): string {
  const cryptoObj = (
    globalThis as {
      crypto?: {
        randomUUID?: () => string;
        getRandomValues?: (arr: Uint8Array) => Uint8Array;
      };
    }
  ).crypto;

  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Returns a stable, non-secret per-installation CSPRNG device UUID.
 * Persisted in SecureStore on native platforms and local memory/session on web.
 * The backend stores only SHA-256("pulsefit-device-v1:" + lower(id)).
 */
export async function getAttendanceDeviceIdentifier(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;

  if (Platform.OS === "web") {
    try {
      const storage = (globalThis as { localStorage?: Storage }).localStorage;
      const existing = storage?.getItem(STORAGE_KEY);
      if (existing && existing.length >= 16) {
        cachedDeviceId = existing;
        return existing;
      }
      const next = createUuidV4();
      storage?.setItem(STORAGE_KEY, next);
      cachedDeviceId = next;
      return next;
    } catch {
      const next = createUuidV4();
      cachedDeviceId = next;
      return next;
    }
  }

  try {
    const existing = await SecureStore.getItemAsync(STORAGE_KEY);
    if (existing && existing.length >= 16) {
      cachedDeviceId = existing;
      return existing;
    }
    const next = createUuidV4();
    await SecureStore.setItemAsync(STORAGE_KEY, next);
    cachedDeviceId = next;
    return next;
  } catch {
    const next = createUuidV4();
    cachedDeviceId = next;
    return next;
  }
}

export function getDefaultAttendanceDeviceLabel(): string {
  const rawName = (Constants as { deviceName?: string | null }).deviceName;
  if (typeof rawName === "string" && rawName.trim().length > 0) {
    return rawName.trim().slice(0, 80);
  }
  if (Platform.OS === "android") return "Android Phone";
  if (Platform.OS === "ios") return "iPhone";
  return "Web Desk Browser";
}

export function getDeviceOsVersionLabel(): string {
  const version = String(Platform.Version ?? "").trim();
  if (Platform.OS === "android") return version ? `Android API ${version}` : "Android";
  if (Platform.OS === "ios") return version ? `iOS ${version}` : "iOS";
  return "Web";
}

export async function getSavedReaderDeviceId(): Promise<string | null> {
  if (cachedReaderId !== undefined) return cachedReaderId;
  if (Platform.OS === "web") {
    try {
      const storage = (globalThis as { localStorage?: Storage }).localStorage;
      const existing = storage?.getItem(READER_ID_STORAGE_KEY) ?? null;
      cachedReaderId = existing && existing.length >= 16 ? existing : null;
      return cachedReaderId;
    } catch {
      cachedReaderId = null;
      return null;
    }
  }
  try {
    const existing = await SecureStore.getItemAsync(READER_ID_STORAGE_KEY);
    cachedReaderId = existing && existing.length >= 16 ? existing : null;
    return cachedReaderId;
  } catch {
    cachedReaderId = null;
    return null;
  }
}

export async function setSavedReaderDeviceId(readerId: string | null): Promise<void> {
  cachedReaderId = readerId;
  if (Platform.OS === "web") {
    try {
      const storage = (globalThis as { localStorage?: Storage }).localStorage;
      if (readerId) {
        storage?.setItem(READER_ID_STORAGE_KEY, readerId);
      } else {
        storage?.removeItem(READER_ID_STORAGE_KEY);
      }
    } catch {
      // Ignore browser storage quota/privacy mode failures.
    }
    return;
  }
  try {
    if (readerId) {
      await SecureStore.setItemAsync(READER_ID_STORAGE_KEY, readerId);
    } else {
      await SecureStore.deleteItemAsync(READER_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore SecureStore failures.
  }
}
