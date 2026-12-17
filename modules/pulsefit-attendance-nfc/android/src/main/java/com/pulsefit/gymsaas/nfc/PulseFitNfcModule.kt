package com.pulsefit.gymsaas.nfc

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.nfc.cardemulation.CardEmulation
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class PulseFitNfcModule : Module() {
  private val reader by lazy {
    PulseFitNfcReader { event ->
      sendEvent("onReaderStateEvent", event)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PulseFitAttendanceNfc")

    Events("onPresentationEvent", "onReaderStateEvent")

    OnCreate {
      PulseFitHceService.eventListener = { event ->
        sendEvent("onPresentationEvent", event)
      }
    }

    OnActivityEntersBackground {
      reader.stopSession(emitStop = true)
      PulseFitHceService.disarm("BACKGROUND")
      clearPreferredHceService(appContext.currentActivity)
    }

    OnActivityDestroys {
      reader.stopSession(emitStop = false)
      PulseFitHceService.disarm("DESTROYED")
    }

    OnDestroy {
      PulseFitHceService.eventListener = null
      reader.stopSession(emitStop = false)
      PulseFitHceService.disarm("MODULE_DESTROYED")
    }

    AsyncFunction("getCapabilities") {
      buildCapabilitiesMap()
    }

    AsyncFunction("isNfcAvailable") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      NfcAdapter.getDefaultAdapter(ctx) != null
    }

    AsyncFunction("isNfcEnabled") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      NfcAdapter.getDefaultAdapter(ctx)?.isEnabled == true
    }

    AsyncFunction("enrollCredential") { options: Map<String, Any?>, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ACTIVITY_UNAVAILABLE", "Android context is not available.", null)
        return@AsyncFunction
      }
      val userId = options["userId"]?.toString()?.trim().orEmpty()
      val gymId = options["gymId"]?.toString()?.trim().orEmpty()
      val deviceIdentifier = options["deviceIdentifier"]?.toString()?.trim().orEmpty()
      val proofNonce = options["proofNonce"]?.toString()
      if (userId.isEmpty() || gymId.isEmpty() || deviceIdentifier.isEmpty()) {
        promise.reject("INVALID_ARGUMENT", "userId, gymId, and deviceIdentifier are required.", null)
        return@AsyncFunction
      }
      try {
        val generated = PulseFitSecureCredential.generateAndSignEnrollment(
          context = ctx,
          userId = userId,
          gymId = gymId,
          deviceIdentifier = deviceIdentifier,
          providedNonce = proofNonce
        )
        val hasHce = ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)
        promise.resolve(
          mapOf(
            "localKeyAlias" to generated.localKeyAlias,
            "publicKeySpkiB64" to generated.publicKeySpkiB64,
            "keyProtectionLevel" to generated.keyProtectionLevel,
            "proofNonce" to generated.proofNonce,
            "proofSignatureB64" to generated.proofSignatureB64,
            "nfcPresentmentCapable" to (NfcAdapter.getDefaultAdapter(ctx) != null && hasHce)
          )
        )
      } catch (ex: Exception) {
        promise.reject("KEY_GENERATION_FAILED", ex.message ?: "Failed to generate AndroidKeyStore EC P-256 key.", ex)
      }
    }

    AsyncFunction("bindEnrolledCredential") { localKeyAlias: String, credentialId: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      PulseFitSecureCredential.bindCredentialId(ctx, localKeyAlias, credentialId)
    }

    AsyncFunction("startCredentialPresentation") { options: Map<String, Any?>, promise: Promise ->
      val ctx = appContext.reactContext
      val activity = appContext.currentActivity
      if (ctx == null || activity == null) {
        promise.reject("ACTIVITY_UNAVAILABLE", "Foreground Activity is required to arm NFC pass.", null)
        return@AsyncFunction
      }
      val adapter = NfcAdapter.getDefaultAdapter(ctx)
      if (adapter == null) {
        promise.reject("NFC_UNAVAILABLE", "This Android device does not have NFC hardware.", null)
        return@AsyncFunction
      }
      if (!ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)) {
        promise.reject("HCE_UNSUPPORTED", "This Android device does not support Host Card Emulation (HCE).", null)
        return@AsyncFunction
      }
      if (!adapter.isEnabled) {
        promise.reject("NFC_DISABLED", "Turn on NFC in Android Settings before tapping.", null)
        return@AsyncFunction
      }
      val credStr = options["credentialId"]?.toString()?.trim().orEmpty()
      val credUuid = try {
        UUID.fromString(credStr)
      } catch (_: Exception) {
        promise.reject("INVALID_ARGUMENT", "Valid credentialId UUID is required.", null)
        return@AsyncFunction
      }
      val explicitAlias = options["localKeyAlias"]?.toString()
      val alias = PulseFitSecureCredential.resolveAliasForCredential(ctx, credStr, explicitAlias)
      if (alias == null) {
        promise.reject("CREDENTIAL_NOT_FOUND", "No hardware key found on this phone for the requested credential. Re-enroll your pass.", null)
        return@AsyncFunction
      }
      val durationMs = (options["durationMs"] as? Number)?.toLong() ?: 90_000L
      val armed = PulseFitHceService.arm(credUuid, alias, durationMs)
      setPreferredHceService(activity, adapter)
      promise.resolve(
        mapOf(
          "armed" to true,
          "credentialId" to armed.credentialId.toString(),
          "armedUntilEpochMs" to armed.armedUntilEpochMs
        )
      )
    }

    AsyncFunction("stopCredentialPresentation") {
      PulseFitHceService.disarm("STOPPED_BY_APP")
      clearPreferredHceService(appContext.currentActivity)
      true
    }

    AsyncFunction("startReaderSession") { challenge: Map<String, Any?>, promise: Promise ->
      val ctx = appContext.reactContext
      val activity = appContext.currentActivity
      if (ctx == null || activity == null) {
        promise.reject("ACTIVITY_UNAVAILABLE", "Foreground Activity is required for NFC Reader Mode.", null)
        return@AsyncFunction
      }
      val adapter = NfcAdapter.getDefaultAdapter(ctx)
      if (adapter == null) {
        promise.reject("NFC_UNAVAILABLE", "This Android device does not have NFC hardware.", null)
        return@AsyncFunction
      }
      if (!adapter.isEnabled) {
        promise.reject("NFC_DISABLED", "NFC is turned off. Enable NFC in Settings to read member taps.", null)
        return@AsyncFunction
      }
      val params = try {
        val challengeId = UUID.fromString(challenge["challengeId"]?.toString().orEmpty())
        val nonce = Base64.decode(challenge["nonceB64"]?.toString().orEmpty(), Base64.DEFAULT)
        val expiresEpochSec = (challenge["expiresAtEpochSec"] as Number).toLong()
        val ctxHash = PulseFitApduProtocol.hexToBytes(challenge["readerContextHashHex"]?.toString().orEmpty())
        val actionCode = (challenge["actionCode"] as? Number)?.toInt() ?: 0
        val protocolVersion = (challenge["protocolVersion"] as? Number)?.toInt() ?: 1
        val aidHex = challenge["aid"]?.toString()?.takeIf { it.isNotBlank() } ?: PulseFitApduProtocol.DEFAULT_AID_HEX
        val timeoutMs = (challenge["timeoutMs"] as? Number)?.toLong() ?: 28_000L
        PulseFitNfcReader.ChallengeParams(
          challengeId = challengeId,
          nonce = nonce,
          expiresEpochSec = expiresEpochSec,
          readerContextHash8 = ctxHash,
          actionCode = actionCode,
          protocolVersion = protocolVersion,
          aidHex = aidHex,
          timeoutMs = timeoutMs
        )
      } catch (ex: Exception) {
        promise.reject("INVALID_ARGUMENT", ex.message ?: "Invalid NFC challenge payload.", ex)
        return@AsyncFunction
      }

      reader.startChallengeSession(
        activity = activity,
        adapter = adapter,
        params = params,
        onSuccess = { result -> promise.resolve(result) },
        onError = { code, message -> promise.reject(code, message, null) }
      )
    }

    AsyncFunction("stopReaderSession") {
      reader.stopSession(emitStop = true)
    }

    AsyncFunction("exchangeApdu") { commandHex: String, aid: String?, timeoutMs: Double?, promise: Promise ->
      val ctx = appContext.reactContext
      val activity = appContext.currentActivity
      if (ctx == null || activity == null) {
        promise.reject("ACTIVITY_UNAVAILABLE", "Foreground Activity is required for APDU exchange.", null)
        return@AsyncFunction
      }
      val adapter = NfcAdapter.getDefaultAdapter(ctx)
      if (adapter == null) {
        promise.reject("NFC_UNAVAILABLE", "NFC hardware is not available.", null)
        return@AsyncFunction
      }
      if (!adapter.isEnabled) {
        promise.reject("NFC_DISABLED", "NFC is disabled.", null)
        return@AsyncFunction
      }
      reader.exchangeRawApdu(
        activity = activity,
        adapter = adapter,
        commandHex = commandHex,
        aidHex = aid,
        timeoutMs = (timeoutMs ?: 5000.0).toLong(),
        onSuccess = { result -> promise.resolve(result) },
        onError = { code, message -> promise.reject(code, message, null) }
      )
    }

    AsyncFunction("getCredentialStatus") { credentialId: String? ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        return@AsyncFunction mapOf(
          "exists" to false,
          "credentialId" to null,
          "localKeyAlias" to null,
          "keyProtectionLevel" to "unknown",
          "counter" to 0,
          "isArmed" to false,
          "armedUntilEpochMs" to null
        )
      }
      val resolvedCred = credentialId?.takeIf { it.isNotBlank() }
        ?: PulseFitSecureCredential.getActiveCredentialId(ctx)
      val alias = PulseFitSecureCredential.resolveAliasForCredential(ctx, resolvedCred)
      val armed = PulseFitHceService.getActiveArmedState()
      val isArmedForThis = armed != null && (resolvedCred == null || armed.credentialId.toString() == resolvedCred)
      mapOf(
        "exists" to (alias != null),
        "credentialId" to if (alias != null) resolvedCred else null,
        "localKeyAlias" to alias,
        "keyProtectionLevel" to if (alias != null) PulseFitSecureCredential.getProtectionLevelForAlias(ctx, alias) else "unknown",
        "counter" to if (alias != null) PulseFitSecureCredential.getCounterForAlias(ctx, alias) else 0L,
        "isArmed" to isArmedForThis,
        "armedUntilEpochMs" to if (isArmedForThis) armed?.armedUntilEpochMs else null
      )
    }

    AsyncFunction("revokeCredential") { credentialId: String?, localKeyAlias: String? ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      PulseFitHceService.disarm("REVOKED")
      clearPreferredHceService(appContext.currentActivity)
      PulseFitSecureCredential.deleteCredential(ctx, credentialId, localKeyAlias)
    }

    AsyncFunction("openNfcSettings") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      try {
        val intent = Intent(Settings.ACTION_NFC_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        activity.startActivity(intent)
        true
      } catch (_: Exception) {
        try {
          val fallback = Intent(Settings.ACTION_WIRELESS_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          activity.startActivity(fallback)
          true
        } catch (_: Exception) {
          false
        }
      }
    }
  }

  private fun buildCapabilitiesMap(): Map<String, Any?> {
    val ctx = appContext.reactContext
    if (ctx == null) {
      return mapOf(
        "platform" to "android",
        "nativeModuleAvailable" to true,
        "hasNfcHardware" to false,
        "isNfcEnabled" to false,
        "canReadIso7816" to false,
        "canPresentCredential" to false,
        "readerBlockReason" to "UNKNOWN",
        "presenterBlockReason" to "UNKNOWN",
        "aid" to PulseFitApduProtocol.DEFAULT_AID_HEX,
        "protocolVersion" to PulseFitApduProtocol.PROTOCOL_VERSION_V1.toInt(),
        "supportsStrongBoxOrSecureEnclave" to false,
        "iosCardSessionEntitled" to false
      )
    }
    val adapter = NfcAdapter.getDefaultAdapter(ctx)
    val hasHardware = adapter != null
    val enabled = adapter?.isEnabled == true
    val hasHce = ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)

    val readerBlock: String? = when {
      !hasHardware -> "HARDWARE_UNSUPPORTED"
      !enabled -> "NFC_DISABLED"
      else -> null
    }
    val presenterBlock: String? = when {
      !hasHardware -> "HARDWARE_UNSUPPORTED"
      !hasHce -> "HCE_UNSUPPORTED"
      !enabled -> "NFC_DISABLED"
      else -> null
    }

    return mapOf(
      "platform" to "android",
      "nativeModuleAvailable" to true,
      "hasNfcHardware" to hasHardware,
      "isNfcEnabled" to enabled,
      "canReadIso7816" to (readerBlock == null),
      "canPresentCredential" to (presenterBlock == null),
      "readerBlockReason" to readerBlock,
      "presenterBlockReason" to presenterBlock,
      "aid" to PulseFitApduProtocol.DEFAULT_AID_HEX,
      "protocolVersion" to PulseFitApduProtocol.PROTOCOL_VERSION_V1.toInt(),
      "supportsStrongBoxOrSecureEnclave" to PulseFitSecureCredential.supportsStrongBox(ctx),
      "iosCardSessionEntitled" to false
    )
  }

  private fun setPreferredHceService(activity: Activity, adapter: NfcAdapter) {
    activity.runOnUiThread {
      try {
        val emulation = CardEmulation.getInstance(adapter)
        emulation.setPreferredService(activity, ComponentName(activity, PulseFitHceService::class.java))
      } catch (_: Exception) {
        // Non-fatal: Android routes by AID registration when preferred service cannot be set.
      }
    }
  }

  private fun clearPreferredHceService(activity: Activity?) {
    if (activity == null) return
    val adapter = NfcAdapter.getDefaultAdapter(activity) ?: return
    activity.runOnUiThread {
      try {
        CardEmulation.getInstance(adapter).unsetPreferredService(activity)
      } catch (_: Exception) {
      }
    }
  }
}
