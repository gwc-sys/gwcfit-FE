package com.pulsefit.gymsaas.nfc

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import java.nio.charset.StandardCharsets
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.util.UUID

internal object PulseFitSecureCredential {
  private const val ANDROID_KEYSTORE = "AndroidKeyStore"
  private const val PREFS_NAME = "pulsefit_attendance_nfc_meta"
  private const val KEY_ACTIVE_CREDENTIAL_ID = "active_credential_id"
  private const val PREFIX_ALIAS_FOR_CRED = "alias_for_cred_"
  private const val PREFIX_LEVEL_FOR_ALIAS = "level_for_alias_"
  private const val PREFIX_COUNTER_FOR_ALIAS = "counter_for_alias_"

  private val counterLock = Any()

  data class GeneratedKeyInfo(
    val localKeyAlias: String,
    val publicKeySpkiB64: String,
    val keyProtectionLevel: String,
    val proofNonce: String,
    val proofSignatureB64: String
  )

  fun supportsStrongBox(context: Context): Boolean {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
      context.packageManager.hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE)
  }

  fun hashDeviceIdentifier(rawIdentifier: String): String {
    val normalized = rawIdentifier.trim().lowercase()
    val digest = MessageDigest.getInstance("SHA-256")
    digest.update("pulsefit-device-v1:".toByteArray(StandardCharsets.UTF_8))
    digest.update(normalized.toByteArray(StandardCharsets.UTF_8))
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  fun generateAndSignEnrollment(
    context: Context,
    userId: String,
    gymId: String,
    deviceIdentifier: String,
    providedNonce: String?
  ): GeneratedKeyInfo {
    val alias = "pulsefit_att_ec_${UUID.randomUUID().toString().replace("-", "")}"
    val keyPair = generateHardwareBackedP256(context, alias)
    val spkiDer = keyPair.public.encoded
    val spkiB64 = Base64.encodeToString(spkiDer, Base64.NO_WRAP)
    val protectionLevel = resolveProtectionLevel(keyPair.private)

    val nonce = if (!providedNonce.isNullOrBlank()) {
      providedNonce.trim()
    } else {
      val rnd = ByteArray(24)
      SecureRandom().nextBytes(rnd)
      Base64.encodeToString(rnd, Base64.NO_WRAP or Base64.URL_SAFE or Base64.NO_PADDING)
    }

    val fpHash = hashDeviceIdentifier(deviceIdentifier)
    val proofMessage = PulseFitApduProtocol.buildEnrollmentProofMessage(
      userId = userId.trim(),
      gymId = gymId.trim(),
      deviceFingerprintHashHex = fpHash,
      proofNonce = nonce
    )
    val rawSig = signRawP1363WithAlias(alias, proofMessage)
    val sigB64 = Base64.encodeToString(rawSig, Base64.NO_WRAP)

    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit()
      .putString(PREFIX_LEVEL_FOR_ALIAS + alias, protectionLevel)
      .putLong(PREFIX_COUNTER_FOR_ALIAS + alias, 0L)
      .apply()

    return GeneratedKeyInfo(
      localKeyAlias = alias,
      publicKeySpkiB64 = spkiB64,
      keyProtectionLevel = protectionLevel,
      proofNonce = nonce,
      proofSignatureB64 = sigB64
    )
  }

  fun bindCredentialId(context: Context, localKeyAlias: String, credentialId: String): Boolean {
    if (!keyExists(localKeyAlias)) return false
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit()
      .putString(PREFIX_ALIAS_FOR_CRED + credentialId, localKeyAlias)
      .putString(KEY_ACTIVE_CREDENTIAL_ID, credentialId)
      .apply()
    return true
  }

  fun resolveAliasForCredential(context: Context, credentialId: String?, explicitAlias: String? = null): String? {
    if (!explicitAlias.isNullOrBlank() && keyExists(explicitAlias)) {
      if (!credentialId.isNullOrBlank()) {
        bindCredentialId(context, explicitAlias, credentialId)
      }
      return explicitAlias
    }
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val targetCred = credentialId?.takeIf { it.isNotBlank() } ?: prefs.getString(KEY_ACTIVE_CREDENTIAL_ID, null)
    if (targetCred.isNullOrBlank()) return null
    val mapped = prefs.getString(PREFIX_ALIAS_FOR_CRED + targetCred, null) ?: return null
    return if (keyExists(mapped)) mapped else null
  }

  fun getActiveCredentialId(context: Context): String? {
    return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_ACTIVE_CREDENTIAL_ID, null)
  }

  fun getProtectionLevelForAlias(context: Context, alias: String): String {
    val cached = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(PREFIX_LEVEL_FOR_ALIAS + alias, null)
    if (!cached.isNullOrBlank()) return cached
    val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    val key = ks.getKey(alias, null) as? PrivateKey ?: return "unknown"
    return resolveProtectionLevel(key)
  }

  fun getCounterForAlias(context: Context, alias: String): Long {
    synchronized(counterLock) {
      return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .getLong(PREFIX_COUNTER_FOR_ALIAS + alias, 0L)
    }
  }

  fun nextCounterForAlias(context: Context, alias: String): Long {
    synchronized(counterLock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val current = prefs.getLong(PREFIX_COUNTER_FOR_ALIAS + alias, 0L)
      val next = current + 1L
      // Synchronous commit guarantees monotonic advance persists before emitting signed APDU.
      prefs.edit().putLong(PREFIX_COUNTER_FOR_ALIAS + alias, next).commit()
      return next
    }
  }

  fun signRawP1363WithAlias(alias: String, message: ByteArray): ByteArray {
    val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    val privateKey = ks.getKey(alias, null) as? PrivateKey
      ?: throw IllegalStateException("Key alias not found in AndroidKeyStore.")
    val signer = Signature.getInstance("SHA256withECDSA")
    signer.initSign(privateKey)
    signer.update(message)
    val derSig = signer.sign()
    return derToRawP1363(derSig, 32)
  }

  fun deleteCredential(context: Context, credentialId: String?, explicitAlias: String?): Boolean {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val alias = explicitAlias?.takeIf { it.isNotBlank() }
      ?: credentialId?.let { prefs.getString(PREFIX_ALIAS_FOR_CRED + it, null) }
      ?: prefs.getString(KEY_ACTIVE_CREDENTIAL_ID, null)?.let { prefs.getString(PREFIX_ALIAS_FOR_CRED + it, null) }

    var removed = false
    if (!alias.isNullOrBlank()) {
      try {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        if (ks.containsAlias(alias)) {
          ks.deleteEntry(alias)
          removed = true
        }
      } catch (_: Exception) {
        // Ignore keystore cleanup errors when key is already gone.
      }
    }

    val editor = prefs.edit()
    if (!credentialId.isNullOrBlank()) {
      editor.remove(PREFIX_ALIAS_FOR_CRED + credentialId)
      if (prefs.getString(KEY_ACTIVE_CREDENTIAL_ID, null) == credentialId) {
        editor.remove(KEY_ACTIVE_CREDENTIAL_ID)
      }
      removed = true
    } else if (explicitAlias.isNullOrBlank()) {
      val active = prefs.getString(KEY_ACTIVE_CREDENTIAL_ID, null)
      if (!active.isNullOrBlank()) {
        editor.remove(PREFIX_ALIAS_FOR_CRED + active)
        editor.remove(KEY_ACTIVE_CREDENTIAL_ID)
      }
    }
    if (!alias.isNullOrBlank()) {
      editor.remove(PREFIX_LEVEL_FOR_ALIAS + alias)
      editor.remove(PREFIX_COUNTER_FOR_ALIAS + alias)
    }
    editor.apply()
    return removed
  }

  fun keyExists(alias: String): Boolean {
    return try {
      val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
      ks.containsAlias(alias)
    } catch (_: Exception) {
      false
    }
  }

  private fun generateHardwareBackedP256(context: Context, alias: String): java.security.KeyPair {
    if (supportsStrongBox(context)) {
      try {
        return createKeyPair(alias, useStrongBox = true)
      } catch (_: StrongBoxUnavailableException) {
        // Fall through cleanly to TEE/default AndroidKeyStore.
      } catch (_: Exception) {
        // Some OEMs throw ProviderException for StrongBox; fall back to TEE.
      }
    }
    return createKeyPair(alias, useStrongBox = false)
  }

  private fun createKeyPair(alias: String, useStrongBox: Boolean): java.security.KeyPair {
    val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, ANDROID_KEYSTORE)
    val builder = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
      .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
      .setDigests(KeyProperties.DIGEST_SHA256)
      .setUserAuthenticationRequired(false)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      builder.setUnlockedDeviceRequired(true)
      if (useStrongBox) {
        builder.setIsStrongBoxBacked(true)
      }
    }
    generator.initialize(builder.build())
    return generator.generateKeyPair()
  }

  private fun resolveProtectionLevel(privateKey: PrivateKey): String {
    return try {
      val factory = KeyFactory.getInstance(privateKey.algorithm, ANDROID_KEYSTORE)
      val info = factory.getKeySpec(privateKey, KeyInfo::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        when (info.securityLevel) {
          KeyProperties.SECURITY_LEVEL_STRONGBOX -> "strongbox"
          KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT -> "tee"
          KeyProperties.SECURITY_LEVEL_SOFTWARE -> "software"
          else -> "unknown"
        }
      } else {
        @Suppress("DEPRECATION")
        if (info.isInsideSecureHardware) "tee" else "software"
      }
    } catch (_: Exception) {
      "unknown"
    }
  }

  /**
   * Convert ASN.1 DER ECDSA signature (`SEQUENCE { r INTEGER, s INTEGER }`) to fixed
   * 64-byte IEEE P1363 (`r || s`, big-endian unsigned) format.
   */
  internal fun derToRawP1363(der: ByteArray, componentLen: Int = 32): ByteArray {
    require(der.size >= 8 && der[0] == 0x30.toByte()) { "Invalid DER ECDSA signature header." }
    var offset = 1
    val seqLenByte = der[offset++].toInt() and 0xFF
    if ((seqLenByte and 0x80) != 0) {
      val lenBytes = seqLenByte and 0x7F
      offset += lenBytes
    }
    require(offset < der.size && der[offset++] == 0x02.toByte()) { "Missing DER INTEGER tag for r." }
    val rLen = der[offset++].toInt() and 0xFF
    val rBytes = der.copyOfRange(offset, offset + rLen)
    offset += rLen

    require(offset < der.size && der[offset++] == 0x02.toByte()) { "Missing DER INTEGER tag for s." }
    val sLen = der[offset++].toInt() and 0xFF
    val sBytes = der.copyOfRange(offset, offset + sLen)

    val out = ByteArray(componentLen * 2)
    copyUnsignedBigEndian(rBytes, out, 0, componentLen)
    copyUnsignedBigEndian(sBytes, out, componentLen, componentLen)
    return out
  }

  private fun copyUnsignedBigEndian(src: ByteArray, dst: ByteArray, dstOffset: Int, len: Int) {
    var start = 0
    while (start < src.size - 1 && src[start] == 0.toByte()) {
      start++
    }
    val significantLen = src.size - start
    require(significantLen <= len) { "ECDSA integer component exceeds $len bytes." }
    System.arraycopy(src, start, dst, dstOffset + (len - significantLen), significantLen)
  }
}
