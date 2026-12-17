import { Platform } from "react-native";
import * as NativeLiveActivity from "../../modules/pulsefit-live-activity/src";
import {
  WORKOUT_LIVE_ACTION_NEXT_METRIC,
  WORKOUT_LIVE_ACTION_STOP,
  WORKOUT_LIVE_CATEGORY_ID,
  WORKOUT_LIVE_CHANNEL_ID,
  WORKOUT_LIVE_NOTIFICATION_ID,
  type LiveTrackActionType,
  type LiveTrackTransport,
  type WorkoutLiveTrackSnapshot,
} from "../utils/workoutLiveTrack";

export type LiveTrackSyncResult = {
  active: boolean;
  transport: LiveTrackTransport;
  reason: string | null;
};

export type NativeLiveActivityAdapter = {
  isSupported: () => Promise<boolean>;
  start: (snapshot: WorkoutLiveTrackSnapshot) => Promise<boolean>;
  update: (snapshot: WorkoutLiveTrackSnapshot) => Promise<boolean>;
  stop: () => Promise<boolean>;
  addActionListener: (listener: (action: LiveTrackActionType) => void) => { remove: () => void };
};

export type LocalNotificationsAdapter = {
  ensureSetup: () => Promise<{ granted: boolean; reason?: string }>;
  presentOrUpdate: (snapshot: WorkoutLiveTrackSnapshot) => Promise<boolean>;
  dismiss: () => Promise<void>;
  addActionListener: (listener: (action: LiveTrackActionType) => void) => { remove: () => void };
};

export type WorkoutLiveTrackController = {
  start: (snapshot: WorkoutLiveTrackSnapshot) => Promise<LiveTrackSyncResult>;
  update: (snapshot: WorkoutLiveTrackSnapshot) => Promise<LiveTrackSyncResult>;
  stop: () => Promise<void>;
  getActiveTransport: () => LiveTrackTransport;
  subscribeActions: (listener: (action: LiveTrackActionType) => void) => { remove: () => void };
};

/**
 * Pure, dependency-injectable controller that coordinates:
 *  1) Native lock-screen Live Activity (Android ongoing chronometer notification / iOS ActivityKit Dynamic Island)
 *  2) Automatic fallback to `expo-notifications` local sticky lock-screen notification with action buttons
 *  3) Honest `in_app_only` state on web, Expo Go, or when notifications are denied
 */
export function createWorkoutLiveTrackController(deps: {
  platform: string;
  nativeAdapter: NativeLiveActivityAdapter | null;
  notificationsAdapter: LocalNotificationsAdapter | null;
}): WorkoutLiveTrackController {
  let currentTransport: LiveTrackTransport = "in_app_only";
  let nativeStarted = false;
  let localNotifStarted = false;

  async function tryLocalNotification(snapshot: WorkoutLiveTrackSnapshot): Promise<LiveTrackSyncResult> {
    if (!deps.notificationsAdapter) {
      currentTransport = "in_app_only";
      return { active: false, transport: "in_app_only", reason: "NOTIFICATIONS_UNAVAILABLE" };
    }
    try {
      const setup = await deps.notificationsAdapter.ensureSetup();
      if (!setup.granted) {
        currentTransport = "in_app_only";
        return {
          active: false,
          transport: "in_app_only",
          reason: setup.reason || "PERMISSION_DENIED",
        };
      }
      const shown = await deps.notificationsAdapter.presentOrUpdate(snapshot);
      if (shown) {
        localNotifStarted = true;
        currentTransport = "local_notification";
        return { active: true, transport: "local_notification", reason: null };
      }
      currentTransport = "in_app_only";
      return { active: false, transport: "in_app_only", reason: "NOTIFICATION_FAILED" };
    } catch {
      currentTransport = "in_app_only";
      return { active: false, transport: "in_app_only", reason: "NOTIFICATION_ERROR" };
    }
  }

  return {
    async start(snapshot: WorkoutLiveTrackSnapshot): Promise<LiveTrackSyncResult> {
      if (deps.platform === "web") {
        currentTransport = "in_app_only";
        return { active: false, transport: "in_app_only", reason: "WEB_UNSUPPORTED" };
      }

      if (deps.nativeAdapter) {
        try {
          const supported = await deps.nativeAdapter.isSupported();
          if (supported) {
            const ok = await deps.nativeAdapter.start(snapshot);
            if (ok) {
              nativeStarted = true;
              currentTransport = "native_live_activity";
              return { active: true, transport: "native_live_activity", reason: null };
            }
          }
        } catch {
          // Fall through cleanly to local lock-screen notification fallback.
        }
      }

      return tryLocalNotification(snapshot);
    },

    async update(snapshot: WorkoutLiveTrackSnapshot): Promise<LiveTrackSyncResult> {
      if (deps.platform === "web") {
        currentTransport = "in_app_only";
        return { active: false, transport: "in_app_only", reason: "WEB_UNSUPPORTED" };
      }

      if (nativeStarted && deps.nativeAdapter) {
        try {
          const ok = await deps.nativeAdapter.update(snapshot);
          if (ok) {
            currentTransport = "native_live_activity";
            return { active: true, transport: "native_live_activity", reason: null };
          }
        } catch {
          nativeStarted = false;
        }
      }

      if (localNotifStarted && deps.notificationsAdapter) {
        try {
          const shown = await deps.notificationsAdapter.presentOrUpdate(snapshot);
          if (shown) {
            currentTransport = "local_notification";
            return { active: true, transport: "local_notification", reason: null };
          }
        } catch {
          localNotifStarted = false;
        }
      }

      return this.start(snapshot);
    },

    async stop(): Promise<void> {
      const wasNative = nativeStarted;
      const wasLocal = localNotifStarted;
      nativeStarted = false;
      localNotifStarted = false;
      currentTransport = "in_app_only";

      const tasks: Array<Promise<unknown>> = [];
      if (wasNative && deps.nativeAdapter) {
        tasks.push(deps.nativeAdapter.stop().catch(() => false));
      }
      if (wasLocal && deps.notificationsAdapter) {
        tasks.push(deps.notificationsAdapter.dismiss().catch(() => undefined));
      }
      await Promise.all(tasks);
    },

    getActiveTransport(): LiveTrackTransport {
      return currentTransport;
    },

    subscribeActions(listener: (action: LiveTrackActionType) => void): { remove: () => void } {
      const subs: Array<{ remove: () => void }> = [];
      if (deps.nativeAdapter) {
        subs.push(deps.nativeAdapter.addActionListener(listener));
      }
      if (deps.notificationsAdapter) {
        subs.push(deps.notificationsAdapter.addActionListener(listener));
      }
      return {
        remove: () => {
          for (const sub of subs) {
            try {
              sub.remove();
            } catch {
              // Ignore cleanup failures
            }
          }
        },
      };
    },
  };
}

let cachedExpoNotifications: any = undefined;
let channelConfigured = false;
let categoryConfigured = false;

function loadExpoNotificationsSafely(): any {
  if (cachedExpoNotifications !== undefined) return cachedExpoNotifications;
  if (Platform.OS === "web") {
    cachedExpoNotifications = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cachedExpoNotifications = require("expo-notifications");
  } catch {
    cachedExpoNotifications = null;
  }
  return cachedExpoNotifications;
}

function mapActionIdentifier(actionId?: string | null): LiveTrackActionType | null {
  if (actionId === WORKOUT_LIVE_ACTION_NEXT_METRIC) return "next_metric";
  if (actionId === WORKOUT_LIVE_ACTION_STOP) return "stop";
  if (
    !actionId ||
    actionId === "expo.modules.notifications.actions.DEFAULT" ||
    actionId === "com.apple.UNNotificationDefaultActionIdentifier"
  ) {
    return "open";
  }
  return null;
}

function buildDefaultNativeAdapter(): NativeLiveActivityAdapter {
  return {
    async isSupported() {
      const caps = await NativeLiveActivity.getCapabilities();
      return Boolean(caps.nativeModuleAvailable && caps.canShowLockScreenLive);
    },
    start: (snapshot) => NativeLiveActivity.startLiveActivity(snapshot),
    update: (snapshot) => NativeLiveActivity.updateLiveActivity(snapshot),
    stop: () => NativeLiveActivity.stopLiveActivity(),
    addActionListener: (listener) =>
      NativeLiveActivity.addActionListener((event) => {
        const mapped = mapActionIdentifier(event?.action);
        if (mapped) listener(mapped);
      }),
  };
}

function buildDefaultNotificationsAdapter(): LocalNotificationsAdapter {
  return {
    async ensureSetup() {
      const Notifications = loadExpoNotificationsSafely();
      if (!Notifications?.scheduleNotificationAsync) {
        return { granted: false, reason: "NOTIFICATIONS_UNAVAILABLE" };
      }

      if (Platform.OS === "android" && !channelConfigured) {
        try {
          await Notifications.setNotificationChannelAsync?.(WORKOUT_LIVE_CHANNEL_ID, {
            name: "Live Workout Tracking",
            description: "Shows live workout progress on your lock screen while tracking.",
            importance: Notifications.AndroidImportance?.LOW ?? 2,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
            sound: null,
            enableVibrate: false,
            showBadge: false,
          });
          channelConfigured = true;
        } catch {
          // Ignore channel setup errors on unsupported runtimes
        }
      }

      if (!categoryConfigured) {
        try {
          await Notifications.setNotificationCategoryAsync?.(WORKOUT_LIVE_CATEGORY_ID, [
            {
              identifier: WORKOUT_LIVE_ACTION_NEXT_METRIC,
              buttonTitle: "Switch View",
              options: { opensAppToForeground: false },
            },
            {
              identifier: WORKOUT_LIVE_ACTION_STOP,
              buttonTitle: "Stop",
              options: { isDestructive: true, opensAppToForeground: false },
            },
          ]);
          categoryConfigured = true;
        } catch {
          // Ignore category setup errors
        }
      }

      let perm = await Notifications.getPermissionsAsync?.();
      const isAllowed = (p: any) =>
        Boolean(
          p?.granted ||
            p?.status === "granted" ||
            (Platform.OS === "ios" &&
              (p?.ios?.status === Notifications.IosAuthorizationStatus?.PROVISIONAL ||
                p?.ios?.status === Notifications.IosAuthorizationStatus?.EPHEMERAL)),
        );

      if (!isAllowed(perm) && perm?.canAskAgain !== false) {
        perm = await Notifications.requestPermissionsAsync?.({
          ios: { allowAlert: true, allowSound: false, allowBadge: false },
        });
      }

      return isAllowed(perm)
        ? { granted: true }
        : { granted: false, reason: "PERMISSION_DENIED" };
    },

    async presentOrUpdate(snapshot: WorkoutLiveTrackSnapshot) {
      const Notifications = loadExpoNotificationsSafely();
      if (!Notifications?.scheduleNotificationAsync) return false;
      await Notifications.scheduleNotificationAsync({
        identifier: WORKOUT_LIVE_NOTIFICATION_ID,
        content: {
          title: snapshot.title,
          subtitle: snapshot.subtitle,
          body: snapshot.body,
          categoryIdentifier: WORKOUT_LIVE_CATEGORY_ID,
          sticky: true,
          autoDismiss: false,
          sound: false,
          color: snapshot.accentColor,
          interruptionLevel: "active",
          data: {
            kind: "workout_live_track",
            activeMode: snapshot.activeMode,
            activeMetric: snapshot.activeMetric,
            startedAtEpochMs: snapshot.startedAtEpochMs,
          },
        },
        trigger:
          Platform.OS === "android"
            ? { channelId: WORKOUT_LIVE_CHANNEL_ID }
            : null,
      });
      return true;
    },

    async dismiss() {
      const Notifications = loadExpoNotificationsSafely();
      if (!Notifications) return;
      await Promise.allSettled([
        Notifications.dismissNotificationAsync?.(WORKOUT_LIVE_NOTIFICATION_ID),
        Notifications.cancelScheduledNotificationAsync?.(WORKOUT_LIVE_NOTIFICATION_ID),
      ]);
    },

    addActionListener(listener: (action: LiveTrackActionType) => void) {
      const Notifications = loadExpoNotificationsSafely();
      if (!Notifications?.addNotificationResponseReceivedListener) {
        return { remove: () => undefined };
      }
      const sub = Notifications.addNotificationResponseReceivedListener((response: any) => {
        const data = response?.notification?.request?.content?.data;
        if (data?.kind !== "workout_live_track") return;
        const mapped = mapActionIdentifier(response?.actionIdentifier);
        if (mapped) listener(mapped);
      });
      return { remove: () => sub?.remove?.() };
    },
  };
}

let sharedController: WorkoutLiveTrackController | null = null;

export function getSharedWorkoutLiveTrackController(): WorkoutLiveTrackController {
  if (!sharedController) {
    sharedController = createWorkoutLiveTrackController({
      platform: Platform.OS,
      nativeAdapter: buildDefaultNativeAdapter(),
      notificationsAdapter: buildDefaultNotificationsAdapter(),
    });
  }
  return sharedController;
}
