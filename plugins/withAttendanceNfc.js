const { withAndroidManifest, withEntitlementsPlist, withInfoPlist } = require("@expo/config-plugins");

const DEFAULT_NFC_AID = "F0504647594D41545401";
const DEFAULT_IOS_USAGE =
  "Allow PulseFit to read member NFC attendance passes using Core NFC ISO 7816.";

/**
 * Expo Config Plugin for PulseFit ISO/IEC 7816-4 Phone-to-Phone NFC Attendance.
 *
 * - Android: Declares `android.permission.NFC` and optional hardware features
 *   (`android.hardware.nfc`, `android.hardware.nfc.hce`, both `required="false"`)
 *   so non-NFC Android devices can still install PulseFit and use dynamic QR.
 *   (The HCE `PulseFitHceService` itself is merged automatically from the local
 *   `pulsefit-attendance-nfc` Android library manifest.)
 * - iOS: Adds `NFCReaderUsageDescription`, ISO 7816 AID selection identifier,
 *   and `com.apple.developer.nfc.readersession.formats: ["TAG"]`.
 * - iOS HCE (`com.apple.developer.nfc.hce`): NEVER emitted by default because
 *   Apple restricts `CoreNFC.CardSession` to approved commercial agreements &
 *   regions. Pass `{ enableIosCardSession: true }` ONLY after Apple grants the
 *   entitlement on your Apple Developer provisioning profile.
 */
function withAttendanceNfc(config, options = {}) {
  const aid = String(options.aid || DEFAULT_NFC_AID).trim().toUpperCase();
  const usageDescription = String(options.nfcReaderUsageDescription || DEFAULT_IOS_USAGE);
  const enableIosCardSession = Boolean(options.enableIosCardSession === true);

  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;

    manifest["uses-permission"] = Array.isArray(manifest["uses-permission"])
      ? manifest["uses-permission"]
      : [];
    const hasNfcPerm = manifest["uses-permission"].some(
      (item) => item?.$?.["android:name"] === "android.permission.NFC",
    );
    if (!hasNfcPerm) {
      manifest["uses-permission"].push({ $: { "android:name": "android.permission.NFC" } });
    }

    manifest["uses-feature"] = Array.isArray(manifest["uses-feature"])
      ? manifest["uses-feature"]
      : [];
    for (const feature of ["android.hardware.nfc", "android.hardware.nfc.hce"]) {
      const existing = manifest["uses-feature"].find(
        (item) => item?.$?.["android:name"] === feature,
      );
      if (!existing) {
        manifest["uses-feature"].push({
          $: { "android:name": feature, "android:required": "false" },
        });
      }
    }

    return mod;
  });

  config = withInfoPlist(config, (mod) => {
    if (!mod.modResults.NFCReaderUsageDescription) {
      mod.modResults.NFCReaderUsageDescription = usageDescription;
    }
    const key = "com.apple.developer.nfc.readersession.iso7816.select-identifiers";
    const existing = Array.isArray(mod.modResults[key]) ? mod.modResults[key] : [];
    if (!existing.includes(aid)) {
      mod.modResults[key] = [...existing, aid];
    }
    return mod;
  });

  config = withEntitlementsPlist(config, (mod) => {
    const formatsKey = "com.apple.developer.nfc.readersession.formats";
    const existingFormats = Array.isArray(mod.modResults[formatsKey])
      ? mod.modResults[formatsKey]
      : [];
    if (!existingFormats.includes("TAG")) {
      mod.modResults[formatsKey] = [...existingFormats, "TAG"];
    }

    // Opt-in ONLY after Apple grants the restricted HCE entitlement & regional approval.
    if (enableIosCardSession) {
      mod.modResults["com.apple.developer.nfc.hce"] = true;
      mod.modResults["com.apple.developer.nfc.hce.iso7816.select-identifier-prefixes"] = [aid];
    }
    return mod;
  });

  return config;
}

module.exports = withAttendanceNfc;
