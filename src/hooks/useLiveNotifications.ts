import { useEffect } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { getActiveRateLimitDelayMs } from "../services/api/client";
import { subscribeNotificationChanges } from "../services/notificationLive";
import { useAuthStore } from "../store/useAuthStore";

const REFRESH_THROTTLE_MS = 10_000;

export function useLiveNotifications(userId: string | undefined) {
  const client = useQueryClient();
  const gymId = useAuthStore((state) => state.user?.gym_id);
  const role = useAuthStore((state) => state.user?.role);

  useEffect(() => {
    if (!userId) return;
    let lastRefreshAt = 0;

    const refresh = () => {
      if (getActiveRateLimitDelayMs() > 0) return;
      const now = Date.now();
      if (now - lastRefreshAt < REFRESH_THROTTLE_MS) return;
      lastRefreshAt = now;
      void client.invalidateQueries({ queryKey: ["notifications"], refetchType: "active" });
      void client.invalidateQueries({ queryKey: ["member", "notifications"], refetchType: "active" });
      void client.invalidateQueries({ queryKey: ["attendance"], refetchType: "active" });
      void client.invalidateQueries({ queryKey: ["member", "attendance"], refetchType: "active" });
    };

    const unsubscribe = subscribeNotificationChanges(userId, refresh);
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });

    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [userId, gymId, role, client]);
}
