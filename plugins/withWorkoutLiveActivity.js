const { withAndroidManifest, withInfoPlist } = require("@expo/config-plugins");

/**
 * Expo Config Plugin enabling PulseFit Lock-Screen Live Workout Tracking:
 *  - iOS: sets `NSSupportsLiveActivities` & `NSSupportsLiveActivitiesFrequentUpdates`
 *    in Info.plist so `ActivityKit` can drive the Lock Screen banner & Dynamic Island
 *    once the SwiftUI Widget Extension (`modules/pulsefit-live-activity/ios/widget/`)
 *    is attached in Xcode / EAS.
 *  - Android: ensures `android.permission.POST_NOTIFICATIONS` exists for the ongoing
 *    lock-screen workout chronometer notification.
 */
function withWorkoutLiveActivity(config) {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.NSSupportsLiveActivities = true;
    mod.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return mod;
  });

  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest["uses-permission"] = Array.isArray(manifest["uses-permission"])
      ? manifest["uses-permission"]
      : [];
    const hasPerm = manifest["uses-permission"].some(
      (item) => item?.$?.["android:name"] === "android.permission.POST_NOTIFICATIONS",
    );
    if (!hasPerm) {
      manifest["uses-permission"].push({
        $: { "android:name": "android.permission.POST_NOTIFICATIONS" },
      });
    }
    return mod;
  });

  return config;
}

module.exports = withWorkoutLiveActivity;
