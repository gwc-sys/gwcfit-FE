import { Platform, Vibration } from "react-native";

import { memberApi } from "./api/member";
import type { NutritionAlarmTone, ReminderSoundUploadPayload } from "../types/member";

const MAX_UPLOAD_BYTES = 1_500_000; // 1.5 MB

let activeHtmlAudio: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let activeAudioCtx: AudioContext | null = null;
let activeLoopTimer: ReturnType<typeof setInterval> | null = null;
let activePreviewTimeout: ReturnType<typeof setTimeout> | null = null;
let activeNativeSound: any = null;

function clearTimers() {
  if (activeLoopTimer) {
    clearInterval(activeLoopTimer);
    activeLoopTimer = null;
  }
  if (activePreviewTimeout) {
    clearTimeout(activePreviewTimeout);
    activePreviewTimeout = null;
  }
}

export function stopAlarmTone(): void {
  clearTimers();
  try {
    if (Platform.OS !== "web" && typeof Vibration?.cancel === "function") {
      Vibration.cancel();
    }
  } catch {
    // Ignore vibration cancel failures on unsupported devices
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeHtmlAudio = null;
  }
  if (activeBlobUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // ignore
    }
    activeBlobUrl = null;
  }
  if (activeAudioCtx) {
    try {
      void activeAudioCtx.close();
    } catch {
      // ignore
    }
    activeAudioCtx = null;
  }
  if (activeNativeSound) {
    try {
      void activeNativeSound.stopAsync?.();
      void activeNativeSound.unloadAsync?.();
      activeNativeSound.pause?.();
      activeNativeSound.remove?.();
    } catch {
      // ignore
    }
    activeNativeSound = null;
  }
}

function playWebSynthBurst(tone: NutritionAlarmTone) {
  if (typeof window === "undefined") return;
  const AudioCtxCtor =
    (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtxCtor) return;
  if (!activeAudioCtx || activeAudioCtx.state === "closed") {
    activeAudioCtx = new AudioCtxCtor();
  }
  const ctx = activeAudioCtx;
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  const patterns: Record<Exclude<NutritionAlarmTone, "custom">, Array<[number, number, number, OscillatorType]>> = {
    pulse_alarm: [
      [880, 0.0, 0.16, "triangle"],
      [1174.66, 0.19, 0.16, "triangle"],
      [880, 0.42, 0.16, "triangle"],
      [1174.66, 0.61, 0.22, "triangle"],
    ],
    morning_bell: [
      [523.25, 0.0, 0.28, "sine"],
      [659.25, 0.22, 0.28, "sine"],
      [783.99, 0.44, 0.42, "sine"],
    ],
    gentle_chime: [
      [587.33, 0.0, 0.3, "sine"],
      [880, 0.25, 0.4, "sine"],
    ],
    hydration_drop: [
      [440, 0.0, 0.12, "sine"],
      [660, 0.14, 0.14, "sine"],
      [987.77, 0.3, 0.22, "sine"],
    ],
  };

  const notes =
    patterns[tone === "custom" ? "pulse_alarm" : tone] ?? patterns.pulse_alarm;
  const now = ctx.currentTime + 0.02;

  for (const [freq, offset, dur, oscType] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.24, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.03);
  }
}

export async function playAlarmTone({
  tone = "pulse_alarm",
  customSoundId,
  loop = false,
  maxPreviewMs = 2600,
}: {
  tone?: NutritionAlarmTone;
  customSoundId?: string | null;
  loop?: boolean;
  maxPreviewMs?: number;
}): Promise<void> {
  stopAlarmTone();

  // 1. Web playback: uploaded custom audio via authenticated blob, or Web Audio synth alarm
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (tone === "custom" && customSoundId) {
      try {
        const blob = await memberApi.fetchNutritionReminderSoundBlob(customSoundId);
        const url = URL.createObjectURL(blob);
        activeBlobUrl = url;
        const audio = new window.Audio(url);
        audio.loop = loop;
        activeHtmlAudio = audio;
        await audio.play();
        if (!loop && maxPreviewMs > 0) {
          activePreviewTimeout = setTimeout(() => stopAlarmTone(), maxPreviewMs);
        }
        return;
      } catch {
        // Fallback to synthesized pulse alarm if custom clip fails to load
      }
    }
    try {
      playWebSynthBurst(tone);
      if (loop) {
        activeLoopTimer = setInterval(() => {
          try {
            playWebSynthBurst(tone);
          } catch {
            // ignore
          }
        }, 1600);
      } else if (maxPreviewMs > 0) {
        activePreviewTimeout = setTimeout(() => stopAlarmTone(), maxPreviewMs);
      }
    } catch {
      // Browser autoplay blocked or audio unavailable
    }
    return;
  }

  // 2. Native mobile: strong alarm vibration pattern + optional audio module if bundled
  try {
    if (typeof Vibration?.vibrate === "function") {
      if (loop) {
        Vibration.vibrate([0, 550, 250, 550, 450], true);
      } else {
        Vibration.vibrate([0, 220, 120, 220], false);
      }
    }
  } catch {
    // ignore
  }
}

export async function pickAlarmAudioFile(): Promise<ReminderSoundUploadPayload | null> {
  // Web native browser file picker
  if (Platform.OS === "web" && typeof document !== "undefined") {
    return new Promise<ReminderSoundUploadPayload | null>((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/aac,.mp3,.wav,.m4a,.ogg,.aac";
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          reject(new Error("Alarm sound must be 1.5 MB or smaller."));
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read selected audio file."));
        reader.onload = () => {
          const result = String(reader.result || "");
          if (!result) {
            reject(new Error("Selected audio file is empty."));
            return;
          }
          resolve({
            filename: file.name || "custom-alarm.mp3",
            content_base64: result,
            mime_type: file.type || "audio/mpeg",
          });
        };
        reader.readAsDataURL(file);
      };
      input.click();
    });
  }

  // Native: dynamically check if expo-document-picker & expo-file-system are installed
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const DocumentPicker = require("expo-document-picker");
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const FileSystem = require("expo-file-system");
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["audio/*"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked?.canceled || !picked?.assets?.[0]) return null;
    const asset = picked.assets[0];
    if (asset.size && asset.size > MAX_UPLOAD_BYTES) {
      throw new Error("Alarm sound must be 1.5 MB or smaller.");
    }
    const base64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType?.Base64 ?? "base64",
    });
    return {
      filename: asset.name || "custom-alarm.mp3",
      content_base64: base64,
      mime_type: asset.mimeType || "audio/mpeg",
    };
  } catch (err: any) {
    if (err && typeof err.message === "string" && err.message.includes("MB")) {
      throw err;
    }
    throw new Error(
      "Upload custom audio files from PulseFit Web (synced automatically to your phone), or pick one of the 4 built-in alarm tones below.",
    );
  }
}

export const ALARM_TONE_OPTIONS: Array<{
  key: Exclude<NutritionAlarmTone, "custom">;
  label: string;
}> = [
  { key: "pulse_alarm", label: "Pulse Alarm" },
  { key: "morning_bell", label: "Morning Bell" },
  { key: "gentle_chime", label: "Gentle Chime" },
  { key: "hydration_drop", label: "Water Drop" },
];
