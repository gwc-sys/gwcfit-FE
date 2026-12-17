export type AndroidStepDetector = {
  sample: (x: number, y: number, z: number, timestampMs?: number) => boolean;
  reset: () => void;
};

/**
 * Foreground fallback for Android devices whose TYPE_STEP_COUNTER is missing
 * or silent. A low-pass gravity estimate makes it work in a pocket, hand, or
 * bag regardless of device orientation.
 */
export function createAndroidStepDetector(): AndroidStepDetector {
  let gravity = 1;
  let armed = true;
  let lastStepAt = 0;

  return {
    sample(x, y, z, timestampMs = Date.now()) {
      if (![x, y, z, timestampMs].every(Number.isFinite)) return false;
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      // Keep the gravity baseline slow enough that repeated walking peaks do
      // not get absorbed and stop registering after the first few steps.
      gravity = gravity * 0.995 + magnitude * 0.005;
      const movement = Math.abs(magnitude - gravity);

      if (armed && movement >= 0.085 && timestampMs - lastStepAt >= 280) {
        armed = false;
        lastStepAt = timestampMs;
        return true;
      }
      if (movement <= 0.035) armed = true;
      return false;
    },
    reset() {
      gravity = 1;
      armed = true;
      lastStepAt = 0;
    },
  };
}
