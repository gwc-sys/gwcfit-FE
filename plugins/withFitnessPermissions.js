const { withAndroidManifest, withEntitlementsPlist } = require("@expo/config-plugins");

const ANDROID_FITNESS_PERMISSIONS = [
  "android.permission.ACTIVITY_RECOGNITION",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.BODY_SENSORS",
  "android.permission.CAMERA",
  "android.permission.health.READ_STEPS",
  "android.permission.health.READ_DISTANCE",
  "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
  "android.permission.health.READ_TOTAL_CALORIES_BURNED",
  "android.permission.health.READ_EXERCISE",
];

/**
 * Expo Config Plugin ensuring ALL Android (API 24-35+) and iPhone (iOS) fitness,
 * step counter, Health Connect, Apple HealthKit, location, camera, and notification
 * permissions and rationale intents are present after every prebuild / EAS build.
 */
function withFitnessPermissions(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;

    // 1. Ensure all required Android runtime & Health Connect permissions exist (and strip accidental tools:node="remove" on CAMERA)
    manifest["uses-permission"] = Array.isArray(manifest["uses-permission"])
      ? manifest["uses-permission"]
      : [];

    manifest["uses-permission"] = manifest["uses-permission"].filter(
      (item) =>
        !(
          item?.$?.["android:name"] === "android.permission.CAMERA" &&
          item?.$?.["tools:node"] === "remove"
        ),
    );

    for (const perm of ANDROID_FITNESS_PERMISSIONS) {
      const exists = manifest["uses-permission"].some(
        (item) => item?.$?.["android:name"] === perm,
      );
      if (!exists) {
        manifest["uses-permission"].push({ $: { "android:name": perm } });
      }
    }

    // 2. Declare Health Connect package visibility (<queries>) for Android 11+
    manifest.queries = Array.isArray(manifest.queries) ? manifest.queries : [{}];
    const queryBlock = manifest.queries[0] || {};
    queryBlock.package = Array.isArray(queryBlock.package) ? queryBlock.package : [];
    const hasHealthPkg = queryBlock.package.some(
      (p) => p?.$?.["android:name"] === "com.google.android.apps.healthdata",
    );
    if (!hasHealthPkg) {
      queryBlock.package.push({ $: { "android:name": "com.google.android.apps.healthdata" } });
    }
    manifest.queries[0] = queryBlock;

    // 3. Add Android 13 Health Connect rationale intent-filter on MainActivity
    const app = manifest.application?.[0];
    if (app) {
      const mainActivity = app.activity?.find(
        (a) => a?.$?.["android:name"] === ".MainActivity",
      );
      if (mainActivity) {
        mainActivity["intent-filter"] = Array.isArray(mainActivity["intent-filter"])
          ? mainActivity["intent-filter"]
          : [];
        const hasRationale = mainActivity["intent-filter"].some((f) =>
          (f.action || []).some(
            (act) => act?.$?.["android:name"] === "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE",
          ),
        );
        if (!hasRationale) {
          mainActivity["intent-filter"].push({
            action: [{ $: { "android:name": "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" } }],
          });
        }
      }

      // 4. Add Android 14+ Health Connect VIEW_PERMISSION_USAGE activity-alias
      app["activity-alias"] = Array.isArray(app["activity-alias"]) ? app["activity-alias"] : [];
      const hasAlias = app["activity-alias"].some(
        (a) => a?.$?.["android:name"] === "ViewPermissionUsageActivity",
      );
      if (!hasAlias) {
        app["activity-alias"].push({
          $: {
            "android:name": "ViewPermissionUsageActivity",
            "android:exported": "true",
            "android:targetActivity": ".MainActivity",
            "android:permission": "android.permission.START_VIEW_PERMISSION_USAGE",
          },
          "intent-filter": [
            {
              action: [{ $: { "android:name": "android.intent.action.VIEW_PERMISSION_USAGE" } }],
              category: [{ $: { "android:name": "android.intent.category.HEALTH_PERMISSIONS" } }],
            },
          ],
        });
      }
    }

    return mod;
  });

  // 5. Add iOS Apple HealthKit entitlement for EAS / Xcode iPhone builds
  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults["com.apple.developer.healthkit"] = true;
    mod.modResults["com.apple.developer.healthkit.access"] = [];
    return mod;
  });

  return config;
}

module.exports = withFitnessPermissions;
