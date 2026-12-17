import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";

import {
  pickAlarmAudioFile,
  playAlarmTone,
  stopAlarmTone,
} from "../services/nutritionAlarmAudio";
import type {
  DailyScheduleSlot,
  MemberNutritionDaySummary,
  NutritionAlarmTone,
  NutritionReminderSettings,
  ReminderSoundUploadPayload,
} from "../types/member";

const DEFAULT_SETTINGS: NutritionReminderSettings = {
  enabled: true,
  wake_time: "07:00",
  sleep_time: "22:30",
  meal_reminders_enabled: true,
  meal_reminder_mode: "alarm",
  water_reminders_enabled: true,
  water_reminder_mode: "notification",
  water_interval_minutes: 120,
  alarm_tone: "pulse_alarm",
  custom_sound_id: null,
  custom_sound_name: null,
  custom_sound_mime: null,
  custom_sound_url: null,
  snooze_minutes: 10,
  meal_time_overrides: {},
  water_custom_times: [],
};

function getNativeNotifications(): any {
  if (Platform.OS === "web") return null;
  if (
    Constants?.appOwnership === "expo" ||
    (Constants as any)?.executionEnvironment === "storeClient"
  ) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require("expo-notifications");
  } catch {
    return null;
  }
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

function showSystemNotification(title: string, body: string, isAlarm: boolean) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      if ("Notification" in window && window.Notification.permission === "granted") {
        new window.Notification(title, {
          body,
          tag: `pulsefit-nutrition-${title}`,
          requireInteraction: isAlarm,
        });
      }
    } catch {
      // ignore desktop notification restrictions
    }
    return;
  }
  const Notifications = getNativeNotifications();
  if (!Notifications?.scheduleNotificationAsync) return;
  void Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: { kind: "nutrition_schedule", route: "MemberMealPlan", isAlarm },
    },
    trigger: null,
  }).catch(() => {});
}

export function useNutritionReminders({
  nutritionDay,
  reminderSettings,
  onMarkFoodDone,
  onAddWater,
  onUploadSound,
  onCheckDueBackend,
}: {
  nutritionDay: MemberNutritionDaySummary | null;
  reminderSettings?: NutritionReminderSettings | null;
  onMarkFoodDone: (foodId: string) => void;
  onAddWater: (deltaMl: number) => void;
  onUploadSound: (payload: ReminderSoundUploadPayload) => void;
  onCheckDueBackend?: (targetDate?: string) => void;
}) {
  const settings = reminderSettings ?? nutritionDay?.reminder_settings ?? DEFAULT_SETTINGS;
  const schedule: DailyScheduleSlot[] = nutritionDay?.daily_schedule ?? [];
  const isToday = nutritionDay?.is_today ?? true;

  const [activeAlarm, setActiveAlarm] = useState<DailyScheduleSlot | null>(null);
  const [activeNotice, setActiveNotice] = useState<DailyScheduleSlot | null>(null);
  const [soundUploadError, setSoundUploadError] = useState<string | null>(null);
  const [isTestingSound, setIsTestingSound] = useState(false);

  const triggeredMapRef = useRef<Record<string, boolean>>({});
  const snoozedUntilRef = useRef<Record<string, number>>({});
  const lastBackendCheckRef = useRef<number>(0);

  // Stop any playing sound on unmount
  useEffect(() => {
    return () => {
      stopAlarmTone();
    };
  }, []);

  // Reset triggered cache when calendar date changes
  useEffect(() => {
    triggeredMapRef.current = {};
    snoozedUntilRef.current = {};
  }, [nutritionDay?.date]);

  // Schedule native local OS notifications for upcoming incomplete slots on standalone builds
  useEffect(() => {
    const Notifications = getNativeNotifications();
    if (!Notifications || !isToday || !settings.enabled) return;

    let cancelled = false;
    const syncNativeSchedule = async () => {
      try {
        if (Platform.OS === "android" && Notifications.setNotificationChannelAsync) {
          await Notifications.setNotificationChannelAsync("nutrition-alarm", {
            name: "PulseFit Meal & Water Alarms",
            importance: Notifications.AndroidImportance?.MAX ?? 5,
            sound: "default",
            vibrationPattern: [0, 500, 250, 500, 250, 500],
            bypassDnd: true,
          });
          await Notifications.setNotificationChannelAsync("nutrition-reminders", {
            name: "PulseFit Meal & Water Notifications",
            importance: Notifications.AndroidImportance?.DEFAULT ?? 3,
            sound: "default",
          });
        }
        const existing = (await Notifications.getAllScheduledNotificationsAsync?.()) ?? [];
        for (const item of existing) {
          if (item?.content?.data?.kind === "nutrition_schedule" && item.identifier) {
            await Notifications.cancelScheduledNotificationAsync?.(item.identifier);
          }
        }
        if (cancelled) return;

        const now = new Date();
        for (const slot of schedule) {
          if (!slot.reminder_enabled || slot.status === "completed") continue;
          const [hh, mm] = slot.time.split(":").map(Number);
          if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;
          const fireAt = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            hh,
            mm,
            0,
            0,
          );
          if (fireAt.getTime() <= now.getTime() + 15_000) continue;
          const isAlarm = slot.reminder_mode === "alarm";
          const channelId = isAlarm ? "nutrition-alarm" : "nutrition-reminders";
          const kindLabel = slot.kind === "meal" ? "Meal" : "Water";
          await Notifications.scheduleNotificationAsync?.({
            content: {
              title: `${kindLabel} ${isAlarm ? "Alarm" : "Reminder"} · ${slot.time}`,
              body: `${slot.title} (${slot.subtitle}) — tap to mark completed.`,
              sound: "default",
              data: {
                kind: "nutrition_schedule",
                route: "MemberMealPlan",
                slotId: slot.slot_id,
                isAlarm,
              },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes?.DATE ?? "date",
              date: fireAt,
              channelId,
            },
          });
        }
      } catch {
        // Ignore OS scheduling permission errors quietly
      }
    };
    void syncNativeSchedule();
    return () => {
      cancelled = true;
    };
  }, [
    isToday,
    settings.enabled,
    settings.meal_reminders_enabled,
    settings.meal_reminder_mode,
    settings.water_reminders_enabled,
    settings.water_reminder_mode,
    schedule,
  ]);

  // Foreground in-day incomplete reminder checker (runs every 20s for today's schedule)
  useEffect(() => {
    if (!isToday || !settings.enabled || schedule.length === 0) return;

    const evaluateNow = () => {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const nowMs = now.getTime();

      for (const slot of schedule) {
        if (!slot.reminder_enabled || slot.status === "completed") continue;
        const snoozeUntil = snoozedUntilRef.current[slot.slot_id] ?? 0;
        if (snoozeUntil > nowMs) continue;
        if (triggeredMapRef.current[slot.slot_id] && snoozeUntil === 0) continue;

        const slotMin = hhmmToMinutes(slot.time);
        if (slotMin < 0) continue;
        const isSnoozeRinging = snoozeUntil > 0 && nowMs >= snoozeUntil;
        const isWithinTriggerWindow = nowMin >= slotMin && nowMin <= slotMin + 15;

        if (isSnoozeRinging || isWithinTriggerWindow) {
          triggeredMapRef.current[slot.slot_id] = true;
          delete snoozedUntilRef.current[slot.slot_id];

          const kindLabel = slot.kind === "meal" ? "Meal" : "Water";
          if (slot.reminder_mode === "alarm") {
            setActiveAlarm(slot);
            void playAlarmTone({
              tone: settings.alarm_tone,
              customSoundId: settings.custom_sound_id,
              loop: true,
            });
            showSystemNotification(
              `${kindLabel} Alarm (${slot.time})`,
              `${slot.title} — ${slot.subtitle}`,
              true,
            );
          } else {
            setActiveNotice(slot);
            showSystemNotification(
              `${kindLabel} Reminder (${slot.time})`,
              `${slot.title} — ${slot.subtitle}`,
              false,
            );
          }
          break;
        }
      }

      // Sync deduplicated bell notification on backend at most once per 5 minutes
      if (onCheckDueBackend && nowMs - lastBackendCheckRef.current > 5 * 60_000) {
        const hasPendingDue = schedule.some(
          (s) => s.reminder_enabled && (s.status === "due" || s.status === "missed"),
        );
        if (hasPendingDue) {
          lastBackendCheckRef.current = nowMs;
          onCheckDueBackend(nutritionDay?.date);
        }
      }
    };

    evaluateNow();
    const timer = setInterval(evaluateNow, 20_000);
    return () => clearInterval(timer);
  }, [
    isToday,
    settings.enabled,
    settings.alarm_tone,
    settings.custom_sound_id,
    schedule,
    nutritionDay?.date,
    onCheckDueBackend,
  ]);

  const previewAlarmSound = async (toneOverride?: NutritionAlarmTone) => {
    setSoundUploadError(null);
    setIsTestingSound(true);
    await playAlarmTone({
      tone: toneOverride ?? settings.alarm_tone,
      customSoundId: settings.custom_sound_id,
      loop: false,
      maxPreviewMs: 2600,
    });
    setTimeout(() => setIsTestingSound(false), 2600);
  };

  const triggerTestReminder = (kind: "meal" | "water") => {
    setSoundUploadError(null);
    const mode = kind === "meal" ? settings.meal_reminder_mode : settings.water_reminder_mode;
    const sampleSlot: DailyScheduleSlot =
      schedule.find((s) => s.kind === kind && s.status !== "completed") ?? {
        slot_id: `test:${kind}:${Date.now()}`,
        kind,
        time: new Date().toTimeString().slice(0, 5),
        title: kind === "meal" ? "Scheduled Meal Intake" : "Water Intake Reminder",
        subtitle:
          kind === "meal"
            ? "Complete your meal to hit today's kcal goal"
            : "+350 ml · Stay on pace for your daily hydration target",
        food_id: null,
        parent_food_id: null,
        calories: kind === "meal" ? 450 : null,
        water_ml: kind === "water" ? 350 : null,
        cumulative_water_ml: null,
        is_split_take: false,
        split_part_index: 1,
        split_total_parts: 1,
        reminder_mode: mode,
        reminder_enabled: true,
        status: "due",
      };

    if (mode === "alarm") {
      setActiveAlarm(sampleSlot);
      void playAlarmTone({
        tone: settings.alarm_tone,
        customSoundId: settings.custom_sound_id,
        loop: true,
      });
    } else {
      setActiveNotice(sampleSlot);
      showSystemNotification(
        `${kind === "meal" ? "Meal" : "Water"} Reminder`,
        `${sampleSlot.title} — ${sampleSlot.subtitle}`,
        false,
      );
    }
  };

  const snoozeActiveAlarm = () => {
    stopAlarmTone();
    if (activeAlarm) {
      snoozedUntilRef.current[activeAlarm.slot_id] =
        Date.now() + (settings.snooze_minutes || 10) * 60_000;
    }
    setActiveAlarm(null);
  };

  const dismissActiveAlarm = () => {
    stopAlarmTone();
    if (activeAlarm) {
      triggeredMapRef.current[activeAlarm.slot_id] = true;
    }
    setActiveAlarm(null);
  };

  const completeActiveAlarm = () => {
    stopAlarmTone();
    const target = activeAlarm ?? activeNotice;
    if (target) {
      triggeredMapRef.current[target.slot_id] = true;
      if (target.kind === "meal" && target.food_id) {
        onMarkFoodDone(target.food_id);
      } else if (target.kind === "water") {
        onAddWater(target.water_ml || 250);
      }
    }
    setActiveAlarm(null);
    setActiveNotice(null);
  };

  const dismissActiveNotice = () => {
    setActiveNotice(null);
  };

  const pickAndUploadSound = async () => {
    setSoundUploadError(null);
    try {
      const picked = await pickAlarmAudioFile();
      if (!picked) return;
      onUploadSound(picked);
    } catch (err: any) {
      setSoundUploadError(err?.message || "Could not upload custom alarm sound.");
    }
  };

  return {
    settings,
    activeAlarm,
    activeNotice,
    isTestingSound,
    soundUploadError,
    previewAlarmSound,
    stopPreviewSound: stopAlarmTone,
    triggerTestReminder,
    snoozeActiveAlarm,
    dismissActiveAlarm,
    completeActiveAlarm,
    dismissActiveNotice,
    pickAndUploadSound,
  };
}
