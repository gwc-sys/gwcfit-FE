package com.pulsefit.gymsaas.nfc

import android.app.Activity
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.TagLostException
import android.nfc.tech.IsoDep
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import java.io.IOException
import java.lang.ref.WeakReference
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

internal class PulseFitNfcReader(
  private val onStateEvent: (Map<String, Any?>) -> Unit
) {
  companion object {
    private const val READER_FLAGS =
      NfcAdapter.FLAG_READER_NFC_A or
        NfcAdapter.FLAG_READER_NFC_B or
        NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK
    private const val ISO_DEP_TIMEOUT_MS = 2500
    private const val PRESENCE_CHECK_DELAY_MS = 250
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val sessionLock = Any()
  private var activeActivityRef: WeakReference<Activity>? = null
  private var activeTimeoutRunnable: Runnable? = null
  private var activeCancelCallback: (() -> Unit)? = null

  data class ChallengeParams(
    val challengeId: UUID,
    val nonce: ByteArray,
    val expiresEpochSec: Long,
    val readerContextHash8: ByteArray,
    val actionCode: Int,
    val protocolVersion: Int,
    val aidHex: String,
    val timeoutMs: Long
  )

  fun startChallengeSession(
    activity: Activity,
    adapter: NfcAdapter,
    params: ChallengeParams,
    onSuccess: (Map<String, Any?>) -> Unit,
    onError: (String, String) -> Unit
  ) {
    stopSession(emitStop = false)
    val settled = AtomicBoolean(false)

    val finishError: (String, String) -> Unit = { code, message ->
      if (settled.compareAndSet(false, true)) {
        disableReaderMode(activity, adapter)
        emit("error", code = code, message = message)
        onError(code, message)
      }
    }

    val finishSuccess: (Map<String, Any?>) -> Unit = { result ->
      if (settled.compareAndSet(false, true)) {
        disableReaderMode(activity, adapter)
        emit("proof_read")
        onSuccess(result)
      }
    }

    val callback = NfcAdapter.ReaderCallback { tag: Tag ->
      if (settled.get()) return@ReaderCallback
      emit("tag_discovered")
      val isoDep = IsoDep.get(tag)
      if (isoDep == null) {
        finishError("PROTOCOL_ERROR", "Tapped device does not expose ISO-DEP (ISO 14443-4 / ISO 7816).")
        return@ReaderCallback
      }
      try {
        val startedMs = SystemClock.elapsedRealtime()
        isoDep.connect()
        isoDep.timeout = ISO_DEP_TIMEOUT_MS

        // 1. SELECT PulseFit attendance applet
        val selectRaw = isoDep.transceive(PulseFitApduProtocol.buildSelectApdu(params.aidHex))
        val (selectData, selectSw) = PulseFitApduProtocol.splitStatusWord(selectRaw)
        if (selectSw != "9000") {
          val (code, msg) = mapStatusWord(selectSw, isSelect = true)
          finishError(code, msg)
          return@ReaderCallback
        }
        val selectResp = PulseFitApduProtocol.parseSelectResponse(selectData)
        if (params.protocolVersion !in selectResp.minVersion..selectResp.maxVersion) {
          finishError("PROTOCOL_ERROR", "Incompatible member pass NFC protocol version.")
          return@ReaderCallback
        }
        if ((selectResp.flags and PulseFitApduProtocol.FLAG_ARMED) == 0) {
          finishError("CREDENTIAL_NOT_ARMED", "Member pass is not armed for tap.")
          return@ReaderCallback
        }

        // 2. SIGN CHALLENGE
        val signCmd = PulseFitApduProtocol.buildSignChallengeApdu(
          version = params.protocolVersion,
          actionCode = params.actionCode,
          challengeId = params.challengeId,
          nonce = params.nonce,
          expiresEpochSec = params.expiresEpochSec,
          readerContextHash8 = params.readerContextHash8
        )
        val signRaw = isoDep.transceive(signCmd)
        val elapsedMs = (SystemClock.elapsedRealtime() - startedMs).coerceAtLeast(0L)
        val (signData, signSw) = PulseFitApduProtocol.splitStatusWord(signRaw)
        if (signSw != "9000") {
          val (code, msg) = mapStatusWord(signSw, isSelect = false)
          finishError(code, msg)
          return@ReaderCallback
        }
        val signResp = PulseFitApduProtocol.parseSignChallengeResponse(signData)
        if (signResp.credentialId != selectResp.credentialId) {
          finishError("PROTOCOL_ERROR", "Signed credential ID did not match SELECT response.")
          return@ReaderCallback
        }

        finishSuccess(
          mapOf(
            "protocolVersion" to signResp.version,
            "keyAlgorithm" to signResp.keyAlgorithm,
            "credentialId" to signResp.credentialId.toString(),
            "challengeId" to params.challengeId.toString(),
            "actionCode" to params.actionCode,
            "counter" to signResp.counter,
            "signatureRawB64" to Base64.encodeToString(signResp.signatureRaw, Base64.NO_WRAP),
            "rfExchangeMs" to elapsedMs,
            "selectFlags" to selectResp.flags
          )
        )
      } catch (_: TagLostException) {
        finishError("TAG_LOST", "Phones moved apart before NFC exchange finished. Hold steady for 1 second.")
      } catch (ex: IOException) {
        finishError("IO_ERROR", ex.message ?: "NFC RF communication error.")
      } catch (ex: IllegalArgumentException) {
        finishError("PROTOCOL_ERROR", ex.message ?: "Malformed ISO 7816 APDU response.")
      } finally {
        try {
          isoDep.close()
        } catch (_: Exception) {
          // Ignore close errors.
        }
      }
    }

    val extras = Bundle().apply {
      putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, PRESENCE_CHECK_DELAY_MS)
    }
    val timeoutRunnable = Runnable {
      finishError("SESSION_TIMEOUT", "NFC reader session timed out waiting for a member phone.")
    }

    synchronized(sessionLock) {
      activeActivityRef = WeakReference(activity)
      activeTimeoutRunnable = timeoutRunnable
      activeCancelCallback = {
        finishError("SESSION_CANCELLED", "NFC reader session was stopped.")
      }
    }

    activity.runOnUiThread {
      try {
        adapter.enableReaderMode(activity, callback, READER_FLAGS, extras)
        mainHandler.postDelayed(timeoutRunnable, params.timeoutMs.coerceIn(5_000L, 60_000L))
        emit("started")
      } catch (ex: Exception) {
        finishError("NFC_UNAVAILABLE", ex.message ?: "Failed to start Android NFC Reader Mode.")
      }
    }
  }

  fun exchangeRawApdu(
    activity: Activity,
    adapter: NfcAdapter,
    commandHex: String,
    aidHex: String?,
    timeoutMs: Long,
    onSuccess: (Map<String, Any?>) -> Unit,
    onError: (String, String) -> Unit
  ) {
    stopSession(emitStop = false)
    val cmdBytes = try {
      PulseFitApduProtocol.hexToBytes(commandHex)
    } catch (ex: Exception) {
      onError("INVALID_ARGUMENT", ex.message ?: "Invalid APDU hex string.")
      return
    }
    val settled = AtomicBoolean(false)

    val finishError: (String, String) -> Unit = { code, msg ->
      if (settled.compareAndSet(false, true)) {
        disableReaderMode(activity, adapter)
        onError(code, msg)
      }
    }

    val callback = NfcAdapter.ReaderCallback { tag ->
      if (settled.get()) return@ReaderCallback
      val isoDep = IsoDep.get(tag)
      if (isoDep == null) {
        finishError("PROTOCOL_ERROR", "Tag does not support ISO-DEP.")
        return@ReaderCallback
      }
      try {
        val startedMs = SystemClock.elapsedRealtime()
        isoDep.connect()
        isoDep.timeout = timeoutMs.coerceIn(500L, 10_000L).toInt()
        if (!aidHex.isNullOrBlank()) {
          val selRaw = isoDep.transceive(PulseFitApduProtocol.buildSelectApdu(aidHex))
          val (_, selSw) = PulseFitApduProtocol.splitStatusWord(selRaw)
          if (selSw != "9000") {
            val (code, msg) = mapStatusWord(selSw, isSelect = true)
            finishError(code, msg)
            return@ReaderCallback
          }
        }
        val respRaw = isoDep.transceive(cmdBytes)
        val elapsedMs = (SystemClock.elapsedRealtime() - startedMs).coerceAtLeast(0L)
        val (data, sw) = PulseFitApduProtocol.splitStatusWord(respRaw)
        if (settled.compareAndSet(false, true)) {
          disableReaderMode(activity, adapter)
          onSuccess(
            mapOf(
              "responseHex" to PulseFitApduProtocol.bytesToHex(data),
              "statusWordHex" to sw,
              "elapsedMs" to elapsedMs
            )
          )
        }
      } catch (_: TagLostException) {
        finishError("TAG_LOST", "NFC tag lost during APDU exchange.")
      } catch (ex: Exception) {
        finishError("IO_ERROR", ex.message ?: "APDU exchange failed.")
      } finally {
        try {
          isoDep.close()
        } catch (_: Exception) {
        }
      }
    }

    val timeoutRunnable = Runnable {
      finishError("SESSION_TIMEOUT", "Raw APDU reader session timed out.")
    }
    synchronized(sessionLock) {
      activeActivityRef = WeakReference(activity)
      activeTimeoutRunnable = timeoutRunnable
      activeCancelCallback = { finishError("SESSION_CANCELLED", "APDU session cancelled.") }
    }
    activity.runOnUiThread {
      try {
        adapter.enableReaderMode(activity, callback, READER_FLAGS, null)
        mainHandler.postDelayed(timeoutRunnable, timeoutMs.coerceIn(3_000L, 30_000L))
      } catch (ex: Exception) {
        finishError("NFC_UNAVAILABLE", ex.message ?: "Unable to enable NFC reader mode.")
      }
    }
  }

  fun stopSession(emitStop: Boolean = true): Boolean {
    val cancel: (() -> Unit)?
    val activity: Activity?
    synchronized(sessionLock) {
      cancel = activeCancelCallback
      activeCancelCallback = null
      activeTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
      activeTimeoutRunnable = null
      activity = activeActivityRef?.get()
      activeActivityRef = null
    }
    if (activity != null) {
      val adapter = NfcAdapter.getDefaultAdapter(activity)
      if (adapter != null) {
        activity.runOnUiThread {
          try {
            adapter.disableReaderMode(activity)
          } catch (_: Exception) {
          }
        }
      }
    }
    if (cancel != null) {
      cancel.invoke()
      if (emitStop) emit("stopped")
      return true
    }
    return false
  }

  private fun disableReaderMode(activity: Activity, adapter: NfcAdapter) {
    synchronized(sessionLock) {
      activeTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
      activeTimeoutRunnable = null
      activeCancelCallback = null
      activeActivityRef = null
    }
    activity.runOnUiThread {
      try {
        adapter.disableReaderMode(activity)
      } catch (_: Exception) {
      }
    }
  }

  private fun mapStatusWord(sw: String, isSelect: Boolean): Pair<String, String> = when (sw) {
    "6982" -> "DEVICE_LOCKED" to "Member must unlock their phone before tapping."
    "6983" -> "CREDENTIAL_NOT_FOUND" to "Member NFC pass key is blocked or unavailable."
    "6985" -> "CREDENTIAL_NOT_ARMED" to "Ask the member to open their PulseFit Pass and tap 'Ready to Tap'."
    "6A82" -> "APPLET_NOT_SELECTED" to (
      if (isSelect) "PulseFit pass applet not found. Ask the member to open PulseFit on Android or use QR."
      else "PulseFit pass applet deselected."
    )
    "6700", "6A86", "6D00", "6E00" -> "PROTOCOL_ERROR" to "NFC protocol rejected command (SW=$sw)."
    else -> "PROTOCOL_ERROR" to "Unexpected NFC status word $sw."
  }

  private fun emit(type: String, code: String? = null, message: String? = null) {
    val payload = mutableMapOf<String, Any?>(
      "type" to type,
      "timestampMs" to System.currentTimeMillis()
    )
    if (code != null) payload["code"] = code
    if (message != null) payload["message"] = message
    try {
      onStateEvent(payload)
    } catch (_: Exception) {
    }
  }
}
