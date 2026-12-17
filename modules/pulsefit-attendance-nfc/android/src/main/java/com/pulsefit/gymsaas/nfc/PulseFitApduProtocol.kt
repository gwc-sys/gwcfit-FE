package com.pulsefit.gymsaas.nfc

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.StandardCharsets
import java.util.UUID

internal object PulseFitApduProtocol {
  const val DEFAULT_AID_HEX = "F0504647594D41545401"
  const val PROTOCOL_VERSION_V1: Byte = 0x01
  const val KEY_ALG_ECDSA_P256_SHA256: Byte = 0x01

  // Command headers
  const val CLA_ISO: Byte = 0x00
  const val INS_SELECT: Byte = 0xA4.toByte()
  const val P1_SELECT_BY_NAME: Byte = 0x04
  const val P2_FIRST_OR_ONLY: Byte = 0x00

  const val CLA_PROPRIETARY: Byte = 0x80.toByte()
  const val INS_SIGN_CHALLENGE: Byte = 0x20

  // SELECT flags bitmask
  const val FLAG_ARMED: Int = 0x01
  const val FLAG_HARDWARE_KEY: Int = 0x02
  const val FLAG_DEVICE_UNLOCKED: Int = 0x04

  // Expected payload sizes
  const val SELECT_RESPONSE_DATA_LEN = 21
  const val SIGN_REQUEST_DATA_LEN = 65
  const val SIGN_RESPONSE_DATA_LEN = 86
  const val TRANSCRIPT_V1_LEN = 105

  // ISO/IEC 7816-4 Status Words
  val SW_OK = byteArrayOf(0x90.toByte(), 0x00)
  val SW_WRONG_LENGTH = byteArrayOf(0x67, 0x00)
  val SW_SECURITY_NOT_SATISFIED = byteArrayOf(0x69, 0x82.toByte())
  val SW_AUTH_METHOD_BLOCKED = byteArrayOf(0x69, 0x83.toByte())
  val SW_CONDITIONS_NOT_SATISFIED = byteArrayOf(0x69, 0x85.toByte())
  val SW_FILE_NOT_FOUND = byteArrayOf(0x6A, 0x82.toByte())
  val SW_INCORRECT_P1P2 = byteArrayOf(0x6A, 0x86.toByte())
  val SW_INS_NOT_SUPPORTED = byteArrayOf(0x6D, 0x00)
  val SW_CLA_NOT_SUPPORTED = byteArrayOf(0x6E, 0x00)
  val SW_UNKNOWN = byteArrayOf(0x6F, 0x00)

  private val DOMAIN_SEPARATOR_V1 = "PULSEFIT-ATT-NFC-V1".toByteArray(StandardCharsets.US_ASCII)
  private val ENROLL_PREFIX_V1 = "PULSEFIT-ENROLL-V1:".toByteArray(StandardCharsets.US_ASCII)

  data class SelectResponse(
    val minVersion: Int,
    val maxVersion: Int,
    val flags: Int,
    val keyAlgorithm: Int,
    val credentialId: UUID,
    val reserved: Int
  )

  data class SignChallengeRequest(
    val version: Int,
    val actionCode: Int,
    val challengeId: UUID,
    val nonce: ByteArray,
    val expiresEpochSec: Long,
    val readerContextHash8: ByteArray
  )

  data class SignChallengeResponse(
    val version: Int,
    val keyAlgorithm: Int,
    val credentialId: UUID,
    val counter: Long,
    val signatureRaw: ByteArray
  )

  fun hexToBytes(hex: String): ByteArray {
    val clean = hex.replace("\\s+".toRegex(), "")
    require(clean.length % 2 == 0) { "Hex string must have even length." }
    val out = ByteArray(clean.length / 2)
    for (i in out.indices) {
      val hi = Character.digit(clean[i * 2], 16)
      val lo = Character.digit(clean[i * 2 + 1], 16)
      require(hi >= 0 && lo >= 0) { "Invalid hex character at index ${i * 2}." }
      out[i] = ((hi shl 4) or lo).toByte()
    }
    return out
  }

  fun bytesToHex(bytes: ByteArray): String {
    val chars = "0123456789ABCDEF"
    val sb = StringBuilder(bytes.size * 2)
    for (b in bytes) {
      val v = b.toInt() and 0xFF
      sb.append(chars[v ushr 4])
      sb.append(chars[v and 0x0F])
    }
    return sb.toString()
  }

  fun uuidToBytes(uuid: UUID): ByteArray {
    val buf = ByteBuffer.allocate(16).order(ByteOrder.BIG_ENDIAN)
    buf.putLong(uuid.mostSignificantBits)
    buf.putLong(uuid.leastSignificantBits)
    return buf.array()
  }

  fun bytesToUuid(bytes: ByteArray, offset: Int = 0): UUID {
    require(offset + 16 <= bytes.size) { "Insufficient bytes for UUID." }
    val buf = ByteBuffer.wrap(bytes, offset, 16).order(ByteOrder.BIG_ENDIAN)
    return UUID(buf.long, buf.long)
  }

  fun buildSelectApdu(aidHex: String = DEFAULT_AID_HEX): ByteArray {
    val aid = hexToBytes(aidHex)
    require(aid.size in 5..16) { "ISO 7816 AID must be 5..16 bytes." }
    val buf = ByteBuffer.allocate(5 + aid.size + 1)
    buf.put(CLA_ISO)
    buf.put(INS_SELECT)
    buf.put(P1_SELECT_BY_NAME)
    buf.put(P2_FIRST_OR_ONLY)
    buf.put(aid.size.toByte())
    buf.put(aid)
    buf.put(0x00) // Le
    return buf.array()
  }

  fun isSelectCommand(apdu: ByteArray, expectedAidHex: String = DEFAULT_AID_HEX): Boolean {
    if (apdu.size < 6) return false
    if (apdu[0] != CLA_ISO || apdu[1] != INS_SELECT || apdu[2] != P1_SELECT_BY_NAME || apdu[3] != P2_FIRST_OR_ONLY) {
      return false
    }
    val lc = apdu[4].toInt() and 0xFF
    if (apdu.size < 5 + lc) return false
    val aid = apdu.copyOfRange(5, 5 + lc)
    return aid.contentEquals(hexToBytes(expectedAidHex))
  }

  fun encodeSelectResponse(credentialId: UUID, flags: Int): ByteArray {
    val buf = ByteBuffer.allocate(SELECT_RESPONSE_DATA_LEN + 2)
    buf.put(PROTOCOL_VERSION_V1)
    buf.put(PROTOCOL_VERSION_V1)
    buf.put((flags and 0xFF).toByte())
    buf.put(KEY_ALG_ECDSA_P256_SHA256)
    buf.put(uuidToBytes(credentialId))
    buf.put(0x00) // reserved
    buf.put(SW_OK)
    return buf.array()
  }

  fun parseSelectResponse(dataWithoutSw: ByteArray): SelectResponse {
    require(dataWithoutSw.size == SELECT_RESPONSE_DATA_LEN) {
      "SELECT response length must be $SELECT_RESPONSE_DATA_LEN bytes, got ${dataWithoutSw.size}."
    }
    return SelectResponse(
      minVersion = dataWithoutSw[0].toInt() and 0xFF,
      maxVersion = dataWithoutSw[1].toInt() and 0xFF,
      flags = dataWithoutSw[2].toInt() and 0xFF,
      keyAlgorithm = dataWithoutSw[3].toInt() and 0xFF,
      credentialId = bytesToUuid(dataWithoutSw, 4),
      reserved = dataWithoutSw[20].toInt() and 0xFF
    )
  }

  fun buildSignChallengeApdu(
    version: Int,
    actionCode: Int,
    challengeId: UUID,
    nonce: ByteArray,
    expiresEpochSec: Long,
    readerContextHash8: ByteArray
  ): ByteArray {
    require(nonce.size == 32) { "Nonce must be 32 bytes." }
    require(readerContextHash8.size == 8) { "readerContextHash8 must be 8 bytes." }
    require(actionCode in 0..2) { "actionCode must be 0, 1, or 2." }
    val buf = ByteBuffer.allocate(5 + SIGN_REQUEST_DATA_LEN + 1).order(ByteOrder.BIG_ENDIAN)
    buf.put(CLA_PROPRIETARY)
    buf.put(INS_SIGN_CHALLENGE)
    buf.put((version and 0xFF).toByte())
    buf.put((actionCode and 0xFF).toByte())
    buf.put(SIGN_REQUEST_DATA_LEN.toByte())
    buf.put(uuidToBytes(challengeId))
    buf.put(nonce)
    buf.putLong(expiresEpochSec)
    buf.put(readerContextHash8)
    buf.put((actionCode and 0xFF).toByte())
    buf.put(0x00) // Le
    return buf.array()
  }

  fun parseSignChallengeCommand(apdu: ByteArray): SignChallengeRequest? {
    if (apdu.size < 5 + SIGN_REQUEST_DATA_LEN) return null
    val lc = apdu[4].toInt() and 0xFF
    if (lc != SIGN_REQUEST_DATA_LEN) return null
    if (apdu.size != 5 + SIGN_REQUEST_DATA_LEN && apdu.size != 5 + SIGN_REQUEST_DATA_LEN + 1) {
      return null
    }
    val version = apdu[2].toInt() and 0xFF
    val headerAction = apdu[3].toInt() and 0xFF
    val bodyAction = apdu[5 + 64].toInt() and 0xFF
    if (headerAction != bodyAction || headerAction !in 0..2) return null

    val challengeId = bytesToUuid(apdu, 5)
    val nonce = apdu.copyOfRange(5 + 16, 5 + 48)
    val expiresEpochSec = ByteBuffer.wrap(apdu, 5 + 48, 8).order(ByteOrder.BIG_ENDIAN).long
    val readerContextHash8 = apdu.copyOfRange(5 + 56, 5 + 64)
    return SignChallengeRequest(
      version = version,
      actionCode = headerAction,
      challengeId = challengeId,
      nonce = nonce,
      expiresEpochSec = expiresEpochSec,
      readerContextHash8 = readerContextHash8
    )
  }

  fun encodeSignChallengeResponse(
    version: Int,
    credentialId: UUID,
    counter: Long,
    signatureRaw64: ByteArray
  ): ByteArray {
    require(signatureRaw64.size == 64) { "Raw ECDSA signature must be 64 bytes (r || s)." }
    val buf = ByteBuffer.allocate(SIGN_RESPONSE_DATA_LEN + 2).order(ByteOrder.BIG_ENDIAN)
    buf.put((version and 0xFF).toByte())
    buf.put(KEY_ALG_ECDSA_P256_SHA256)
    buf.put(uuidToBytes(credentialId))
    buf.putInt((counter and 0xFFFFFFFFL).toInt())
    buf.put(signatureRaw64)
    buf.put(SW_OK)
    return buf.array()
  }

  fun parseSignChallengeResponse(dataWithoutSw: ByteArray): SignChallengeResponse {
    require(dataWithoutSw.size == SIGN_RESPONSE_DATA_LEN) {
      "SIGN CHALLENGE response length must be $SIGN_RESPONSE_DATA_LEN bytes, got ${dataWithoutSw.size}."
    }
    val version = dataWithoutSw[0].toInt() and 0xFF
    val keyAlg = dataWithoutSw[1].toInt() and 0xFF
    val credentialId = bytesToUuid(dataWithoutSw, 2)
    val counterSigned = ByteBuffer.wrap(dataWithoutSw, 18, 4).order(ByteOrder.BIG_ENDIAN).int
    val counter = counterSigned.toLong() and 0xFFFFFFFFL
    val sig = dataWithoutSw.copyOfRange(22, 86)
    return SignChallengeResponse(
      version = version,
      keyAlgorithm = keyAlg,
      credentialId = credentialId,
      counter = counter,
      signatureRaw = sig
    )
  }

  /**
   * Canonical 105-byte signed transcript matching Python `build_nfc_transcript_v1` byte-for-byte:
   *   "PULSEFIT-ATT-NFC-V1" (19) || ver (1) || credential_id (16) || challenge_id (16)
   *   || nonce (32) || expires_epoch_sec (8 u64 BE) || reader_context_hash8 (8)
   *   || action_code (1) || counter (4 u32 BE)
   */
  fun buildTranscriptV1(
    version: Int,
    credentialId: UUID,
    challengeId: UUID,
    nonce: ByteArray,
    expiresEpochSec: Long,
    readerContextHash8: ByteArray,
    actionCode: Int,
    counter: Long
  ): ByteArray {
    require(version == PROTOCOL_VERSION_V1.toInt()) { "Unsupported protocol version: $version" }
    require(nonce.size == 32) { "Nonce must be 32 bytes." }
    require(readerContextHash8.size == 8) { "readerContextHash8 must be 8 bytes." }
    require(actionCode in 0..2) { "Invalid action_code: $actionCode" }
    val buf = ByteBuffer.allocate(TRANSCRIPT_V1_LEN).order(ByteOrder.BIG_ENDIAN)
    buf.put(DOMAIN_SEPARATOR_V1)
    buf.put((version and 0xFF).toByte())
    buf.put(uuidToBytes(credentialId))
    buf.put(uuidToBytes(challengeId))
    buf.put(nonce)
    buf.putLong(expiresEpochSec)
    buf.put(readerContextHash8)
    buf.put((actionCode and 0xFF).toByte())
    buf.putInt((counter and 0xFFFFFFFFL).toInt())
    return buf.array()
  }

  fun buildEnrollmentProofMessage(
    userId: String,
    gymId: String,
    deviceFingerprintHashHex: String,
    proofNonce: String
  ): ByteArray {
    val body = "$userId|$gymId|$deviceFingerprintHashHex|$proofNonce".toByteArray(StandardCharsets.UTF_8)
    return ENROLL_PREFIX_V1 + body
  }

  fun splitStatusWord(rawResponse: ByteArray): Pair<ByteArray, String> {
    require(rawResponse.size >= 2) { "APDU response shorter than 2 bytes." }
    val data = rawResponse.copyOfRange(0, rawResponse.size - 2)
    val sw = bytesToHex(rawResponse.copyOfRange(rawResponse.size - 2, rawResponse.size))
    return data to sw
  }
}
