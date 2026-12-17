package com.pulsefit.gymsaas.nfc

import android.app.KeyguardManager
import android.content.Context
import android.nfc.cardemulation.HostApduService
import android.os.Bundle
import android.os.SystemClock
import java.util.UUID

class PulseFitHceService : HostApduService() {
  private var selectedInSession = false

  override fun processCommandApdu(commandApdu: ByteArray?, extras: Bundle?): ByteArray {
    if (commandApdu == null || commandApdu.size < 4) {
      return PulseFitApduProtocol.SW_WRONG_LENGTH
    }

    val cla = commandApdu[0]
    val ins = commandApdu[1]

    // 1. SELECT AID (00 A4 04 00 0A F0504647594D41545401 00)
    if (cla == PulseFitApduProtocol.CLA_ISO && ins == PulseFitApduProtocol.INS_SELECT) {
      if (!PulseFitApduProtocol.isSelectCommand(commandApdu)) {
        selectedInSession = false
        return PulseFitApduProtocol.SW_FILE_NOT_FOUND
      }
      if (isDeviceLocked()) {
        selectedInSession = false
        emitEvent("rejected", statusWordHex = "6982", reason = "DEVICE_LOCKED")
        return PulseFitApduProtocol.SW_SECURITY_NOT_SATISFIED
      }
      val state = getActiveArmedState()
      if (state == null) {
        selectedInSession = false
        emitEvent("rejected", statusWordHex = "6985", reason = "CREDENTIAL_NOT_ARMED")
        return PulseFitApduProtocol.SW_CONDITIONS_NOT_SATISFIED
      }
      val level = PulseFitSecureCredential.getProtectionLevelForAlias(applicationContext, state.keyAlias)
      var flags = PulseFitApduProtocol.FLAG_ARMED or PulseFitApduProtocol.FLAG_DEVICE_UNLOCKED
      if (level == "strongbox" || level == "tee") {
        flags = flags or PulseFitApduProtocol.FLAG_HARDWARE_KEY
      }
      selectedInSession = true
      emitEvent("selected", credentialId = state.credentialId.toString())
      return PulseFitApduProtocol.encodeSelectResponse(state.credentialId, flags)
    }

    // 2. SIGN CHALLENGE (80 20 <ver> <action> 41 <65B> 00)
    if (cla == PulseFitApduProtocol.CLA_PROPRIETARY) {
      if (ins != PulseFitApduProtocol.INS_SIGN_CHALLENGE) {
        return PulseFitApduProtocol.SW_INS_NOT_SUPPORTED
      }
      if (!selectedInSession) {
        emitEvent("rejected", statusWordHex = "6985", reason = "APPLET_NOT_SELECTED")
        return PulseFitApduProtocol.SW_CONDITIONS_NOT_SATISFIED
      }
      if (isDeviceLocked()) {
        emitEvent("rejected", statusWordHex = "6982", reason = "DEVICE_LOCKED")
        return PulseFitApduProtocol.SW_SECURITY_NOT_SATISFIED
      }
      val state = getActiveArmedState()
      if (state == null) {
        emitEvent("rejected", statusWordHex = "6985", reason = "CREDENTIAL_NOT_ARMED")
        return PulseFitApduProtocol.SW_CONDITIONS_NOT_SATISFIED
      }

      val nowElapsed = SystemClock.elapsedRealtime()
      synchronized(stateLock) {
        if (nowElapsed - lastSignElapsedMs < SIGN_DEBOUNCE_MS) {
          emitEvent("rejected", credentialId = state.credentialId.toString(), statusWordHex = "6985", reason = "DEBOUNCE")
          return PulseFitApduProtocol.SW_CONDITIONS_NOT_SATISFIED
        }
      }

      val parsed = PulseFitApduProtocol.parseSignChallengeCommand(commandApdu)
      if (parsed == null) {
        return if (commandApdu.size >= 5 && (commandApdu[4].toInt() and 0xFF) != PulseFitApduProtocol.SIGN_REQUEST_DATA_LEN) {
          PulseFitApduProtocol.SW_WRONG_LENGTH
        } else {
          PulseFitApduProtocol.SW_INCORRECT_P1P2
        }
      }
      if (parsed.version != PulseFitApduProtocol.PROTOCOL_VERSION_V1.toInt()) {
        return PulseFitApduProtocol.SW_INCORRECT_P1P2
      }

      // Allow minor local clock drift (up to 5 minutes); server strictly enforces 30s challenge TTL.
      val nowEpochSec = System.currentTimeMillis() / 1000L
      if (parsed.expiresEpochSec > 0 && nowEpochSec - parsed.expiresEpochSec > MAX_CLOCK_SKEW_SEC) {
        emitEvent(
          "rejected",
          credentialId = state.credentialId.toString(),
          challengeId = parsed.challengeId.toString(),
          statusWordHex = "6985",
          reason = "CHALLENGE_STALE"
        )
        return PulseFitApduProtocol.SW_CONDITIONS_NOT_SATISFIED
      }

      return try {
        val counter = PulseFitSecureCredential.nextCounterForAlias(applicationContext, state.keyAlias)
        val transcript = PulseFitApduProtocol.buildTranscriptV1(
          version = parsed.version,
          credentialId = state.credentialId,
          challengeId = parsed.challengeId,
          nonce = parsed.nonce,
          expiresEpochSec = parsed.expiresEpochSec,
          readerContextHash8 = parsed.readerContextHash8,
          actionCode = parsed.actionCode,
          counter = counter
        )
        val rawSig = PulseFitSecureCredential.signRawP1363WithAlias(state.keyAlias, transcript)
        synchronized(stateLock) {
          lastSignElapsedMs = SystemClock.elapsedRealtime()
        }
        emitEvent(
          "signed",
          credentialId = state.credentialId.toString(),
          challengeId = parsed.challengeId.toString(),
          counter = counter,
          statusWordHex = "9000"
        )
        PulseFitApduProtocol.encodeSignChallengeResponse(
          version = parsed.version,
          credentialId = state.credentialId,
          counter = counter,
          signatureRaw64 = rawSig
        )
      } catch (_: Exception) {
        emitEvent(
          "rejected",
          credentialId = state.credentialId.toString(),
          challengeId = parsed.challengeId.toString(),
          statusWordHex = "6F00",
          reason = "SIGN_ERROR"
        )
        PulseFitApduProtocol.SW_UNKNOWN
      }
    }

    return PulseFitApduProtocol.SW_CLA_NOT_SUPPORTED
  }

  override fun onDeactivated(reason: Int) {
    selectedInSession = false
    val label = when (reason) {
      DEACTIVATION_LINK_LOSS -> "LINK_LOSS"
      DEACTIVATION_DESELECTED -> "DESELECTED"
      else -> "UNKNOWN"
    }
    emitEvent("deactivated", reason = label)
  }

  private fun isDeviceLocked(): Boolean {
    val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager ?: return false
    return km.isDeviceLocked
  }

  companion object {
    private const val SIGN_DEBOUNCE_MS = 3_000L
    private const val MAX_CLOCK_SKEW_SEC = 300L

    data class ArmedState(
      val credentialId: UUID,
      val keyAlias: String,
      val armedUntilElapsedMs: Long,
      val armedUntilEpochMs: Long
    )

    private val stateLock = Any()
    private var armedState: ArmedState? = null
    private var lastSignElapsedMs: Long = 0L

    @Volatile
    var eventListener: ((Map<String, Any?>) -> Unit)? = null

    fun arm(credentialId: UUID, keyAlias: String, durationMs: Long): ArmedState {
      val boundedDuration = durationMs.coerceIn(10_000L, 180_000L)
      val untilElapsed = SystemClock.elapsedRealtime() + boundedDuration
      val untilEpoch = System.currentTimeMillis() + boundedDuration
      val next = ArmedState(credentialId, keyAlias, untilElapsed, untilEpoch)
      synchronized(stateLock) {
        armedState = next
      }
      emitEvent("armed", credentialId = credentialId.toString())
      return next
    }

    fun disarm(reason: String = "MANUAL") {
      val previous: ArmedState?
      synchronized(stateLock) {
        previous = armedState
        armedState = null
      }
      if (previous != null) {
        emitEvent("disarmed", credentialId = previous.credentialId.toString(), reason = reason)
      }
    }

    fun getActiveArmedState(): ArmedState? {
      synchronized(stateLock) {
        val current = armedState ?: return null
        if (SystemClock.elapsedRealtime() > current.armedUntilElapsedMs) {
          armedState = null
          emitEvent("disarmed", credentialId = current.credentialId.toString(), reason = "EXPIRED")
          return null
        }
        return current
      }
    }

    private fun emitEvent(
      type: String,
      credentialId: String? = null,
      challengeId: String? = null,
      counter: Long? = null,
      statusWordHex: String? = null,
      reason: String? = null
    ) {
      val payload = mutableMapOf<String, Any?>(
        "type" to type,
        "timestampMs" to System.currentTimeMillis()
      )
      if (credentialId != null) payload["credentialId"] = credentialId
      if (challengeId != null) payload["challengeId"] = challengeId
      if (counter != null) payload["counter"] = counter
      if (statusWordHex != null) payload["statusWordHex"] = statusWordHex
      if (reason != null) payload["reason"] = reason
      try {
        eventListener?.invoke(payload)
      } catch (_: Exception) {
        // Never allow JS callback exceptions to disrupt HCE APDU processing.
      }
    }
  }
}
