import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../store/useAuthStore";
import { getApiErrorMessage, getApiStatus } from "../services/api/client";
import { memberApi } from "../services/api/member";
import type { ActivitySessionInput, MemberActivitySync } from "../types/member";

async function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setStoredItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Ignore storage errors
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage errors
  }
}

function normalizeDateKey(rawDate: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
  const parsed = new Date(rawDate);
  if (!Number.isFinite(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
}

export type ActivitySyncSnapshot = {
  date: string;
  hours: number[];
  status: string;
  calories: number;
  target: number;
  measuredDistanceKm?: number | null;
  distanceSource?: "health_kit" | "health_connect" | "gps" | "estimated_stride";
  dataSource?: "ios_pedometer" | "android_foreground" | "health_kit" | "health_connect" | "none";
  activeMinutes?: number;
  sessions?: ActivitySessionInput[];
  backgroundSyncEnabled?: boolean;
};

export function useActivitySync(snapshot: ActivitySyncSnapshot) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const [syncStatus, setSyncStatus] = useState(Platform.OS === "web" ? "saved" : "pending");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const flush = useRef<(() => Promise<void>) | null>(null);
  const capture = useRef<((s: ActivitySyncSnapshot) => void) | null>(null);
  const latest = useRef(snapshot);
  latest.current = snapshot;
  const signature = JSON.stringify(snapshot);

  useEffect(() => {
    if (!userId) return;
    // Web displays synchronized mobile records and does not upload local fake steps
    if (Platform.OS === "web") {
      setSyncStatus("saved");
      setPendingCount(0);
      return;
    }

    let disposed = false;
    let busy = false;
    let lastAttempt = 0;
    let pending: Record<string, MemberActivitySync> = {};
    let device = "";
    let writes = Promise.resolve();
    const queueKey = `activity-queue-${userId}`;
    const metaKey = `activity-sync-meta-${userId}`;

    const persist = () => {
      const data = JSON.stringify(pending);
      if (!disposed) setPendingCount(Object.keys(pending).length);
      writes = writes.then(() => setStoredItem(queueKey, data)).catch(() => {
        if (!disposed) setSyncStatus("local-error");
      });
    };

    const drain = async () => {
      if (disposed || busy || !device || useAuthStore.getState().user?.id !== userId) return;
      if (Object.keys(pending).length === 0) {
        if (!disposed) setSyncStatus("saved");
        return;
      }
      busy = true;
      lastAttempt = Date.now();
      try {
        for (const [dateKey, data] of Object.entries(pending).sort()) {
          if (disposed) break;
          await memberApi.syncActivity(data);
          if (disposed) break;
          if (pending[dateKey] === data) delete pending[dateKey];
          persist();
        }
        if (!disposed) {
          const syncedIso = new Date().toISOString();
          setLastSyncedAt(syncedIso);
          void setStoredItem(metaKey, JSON.stringify({ lastSyncedAt: syncedIso }));
          setError(null);
          setSyncStatus(Object.keys(pending).length ? "pending" : "saved");
          void queryClient.invalidateQueries({ queryKey: ["member", "activity"] });
          void queryClient.invalidateQueries({ queryKey: ["member", "dashboard"] });
          void queryClient.invalidateQueries({ queryKey: ["member", "health-settings"] });
        }
      } catch (failure) {
        if (!disposed) {
          const status = getApiStatus(failure);
          setSyncStatus(status ? "server-error" : "offline");
          setError(
            status === 404
              ? "Activity saving is unavailable on the backend. Update or restart the backend, then retry."
              : getApiErrorMessage(failure),
          );
        }
      } finally {
        busy = false;
      }
    };

    const save = (s: ActivitySyncSnapshot) => {
      const dateKey = normalizeDateKey(s.date);
      if (!dateKey) return;
      const previous = pending[dateKey];
      const hasSteps = Array.isArray(s.hours) && s.hours.length === 24 && s.hours.some((h) => h > 0);
      const isTracking = s.status === "tracking" || hasSteps;
      // Do not queue empty unpermitted payloads when sensors haven't been granted
      if (!isTracking && !previous && !(s.sessions && s.sessions.length > 0)) {
        return;
      }
      const resolvedSource: MemberActivitySync["source"] = isTracking
        ? s.dataSource && s.dataSource !== "none"
          ? s.dataSource
          : Platform.OS === "ios"
            ? "ios_pedometer"
            : "android_foreground"
        : "dashboard";
      const totalSteps = Array.isArray(s.hours) ? s.hours.reduce((a, b) => a + b, 0) : 0;
      const clientSyncId = `${device}:${dateKey}:${totalSteps}:${Math.round((s.measuredDistanceKm ?? 0) * 1000)}:${s.sessions?.length ?? 0}`;

      pending[dateKey] = {
        activity_date: dateKey,
        utc_offset_minutes: -new Date().getTimezoneOffset(),
        device_id: device,
        source: resolvedSource,
        client_sync_id: clientSyncId,
        ...(isTracking && Array.isArray(s.hours) && s.hours.length === 24
          ? { hourly_steps: s.hours }
          : previous?.hourly_steps
            ? { hourly_steps: previous.hourly_steps, source: previous.source }
            : {}),
        ...(typeof s.measuredDistanceKm === "number" && s.measuredDistanceKm > 0
          ? {
              measured_distance_km: s.measuredDistanceKm,
              distance_source: s.distanceSource ?? "gps",
            }
          : {}),
        ...(typeof s.activeMinutes === "number" && s.activeMinutes > 0
          ? { active_minutes: s.activeMinutes }
          : {}),
        ...(s.sessions && s.sessions.length > 0 ? { sessions: s.sessions } : {}),
      };
      setSyncStatus("pending");
      persist();
      if (Date.now() - lastAttempt >= 2000) void drain();
    };

    void (async () => {
      try {
        device =
          (await getStoredItem("activity-device-id")) ??
          `${Platform.OS}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await setStoredItem("activity-device-id", device);
        const storedMeta = JSON.parse((await getStoredItem(metaKey)) ?? "null");
        if (storedMeta?.lastSyncedAt && !disposed) {
          setLastSyncedAt(String(storedMeta.lastSyncedAt));
        }
        const stored = JSON.parse((await getStoredItem(queueKey)) ?? "{}");
        if (stored && typeof stored === "object" && !Array.isArray(stored)) pending = stored;
        if (disposed) return;
        setPendingCount(Object.keys(pending).length);
        flush.current = drain;
        capture.current = save;
        save(latest.current);
        void drain();
      } catch {
        if (!disposed) setSyncStatus("local-error");
      }
    })();

    const interval = setInterval(() => {
      if (AppState.currentState === "active" && Object.keys(pending).length) {
        void drain();
      }
    }, 15000);

    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void drain();
      } else if (state === "background" && latest.current.backgroundSyncEnabled !== false) {
        void drain();
      }
    });

    return () => {
      disposed = true;
      capture.current = null;
      flush.current = null;
      clearInterval(interval);
      listener.remove();
    };
  }, [userId, queryClient]);

  useEffect(() => {
    capture.current?.(latest.current);
  }, [signature]);

  return {
    status: syncStatus,
    lastSyncedAt,
    pendingCount,
    error,
    retry: () => flush.current?.(),
  };
}
