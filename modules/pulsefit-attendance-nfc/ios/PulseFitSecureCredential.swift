import CryptoKit
import Foundation
import Security

internal enum PulseFitSecureCredential {
  private static let tagPrefix = "com.pulsefit.gymsaas.nfc.key."
  private static let defaultsPrefix = "pulsefit_att_nfc_"
  private static let keyActiveCredentialId = defaultsPrefix + "active_cred_id"
  private static let keyAliasForCredPrefix = defaultsPrefix + "alias_"
  private static let keyLevelForAliasPrefix = defaultsPrefix + "level_"
  private static let keyCounterForAliasPrefix = defaultsPrefix + "counter_"

  /// ASN.1 X.509 SubjectPublicKeyInfo header for uncompressed secp256r1 (65-byte EC point).
  private static let p256SpkiHeader = Data([
    0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2A, 0x86,
    0x48, 0xCE, 0x3D, 0x02, 0x01, 0x06, 0x08, 0x2A,
    0x86, 0x48, 0xCE, 0x3D, 0x03, 0x01, 0x07, 0x03,
    0x42, 0x00,
  ])

  struct GeneratedKeyInfo {
    let localKeyAlias: String
    let publicKeySpkiB64: String
    let keyProtectionLevel: String
    let proofNonce: String
    let proofSignatureB64: String
  }

  static var supportsSecureEnclave: Bool {
    #if targetEnvironment(simulator)
    return false
    #else
    return SecureEnclave.isAvailable
    #endif
  }

  static func hashDeviceIdentifier(_ rawIdentifier: String) -> String {
    let normalized = rawIdentifier.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    var material = Data("pulsefit-device-v1:".utf8)
    material.append(Data(normalized.utf8))
    let digest = SHA256.hash(data: material)
    return digest.map { String(format: "%02x", $0) }.joined()
  }

  static func generateAndSignEnrollment(
    userId: String,
    gymId: String,
    deviceIdentifier: String,
    providedNonce: String?
  ) throws -> GeneratedKeyInfo {
    let alias = "pulsefit_att_ec_\(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased())"
    let (privateKey, level) = try createP256Key(alias: alias)

    guard let publicKey = SecKeyCopyPublicKey(privateKey) else {
      throw NSError(domain: "PulseFitNfc", code: 1001, userInfo: [NSLocalizedDescriptionKey: "Failed to extract EC P-256 public key."])
    }
    var exportError: Unmanaged<CFError>?
    guard let rawPublic = SecKeyCopyExternalRepresentation(publicKey, &exportError) as Data? else {
      let msg = exportError?.takeRetainedValue().localizedDescription ?? "Unable to export public key."
      throw NSError(domain: "PulseFitNfc", code: 1002, userInfo: [NSLocalizedDescriptionKey: msg])
    }
    guard rawPublic.count == 65, rawPublic[0] == 0x04 else {
      throw NSError(domain: "PulseFitNfc", code: 1003, userInfo: [NSLocalizedDescriptionKey: "Unexpected uncompressed P-256 public key length."])
    }

    var spki = Data(p256SpkiHeader)
    spki.append(rawPublic)
    let spkiB64 = spki.base64EncodedString()

    let nonce: String
    if let provided = providedNonce?.trimmingCharacters(in: .whitespacesAndNewlines), !provided.isEmpty {
      nonce = provided
    } else {
      var bytes = [UInt8](repeating: 0, count: 24)
      _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
      nonce = Data(bytes)
        .base64EncodedString()
        .replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_")
        .replacingOccurrences(of: "=", with: "")
    }

    let fpHash = hashDeviceIdentifier(deviceIdentifier)
    let proofMsg = PulseFitApduProtocol.buildEnrollmentProofMessage(
      userId: userId.trimmingCharacters(in: .whitespacesAndNewlines),
      gymId: gymId.trimmingCharacters(in: .whitespacesAndNewlines),
      deviceFingerprintHashHex: fpHash,
      proofNonce: nonce
    )
    let rawSig = try signRawP1363(privateKey: privateKey, message: proofMsg)

    let defaults = UserDefaults.standard
    defaults.set(level, forKey: keyLevelForAliasPrefix + alias)
    defaults.set(0, forKey: keyCounterForAliasPrefix + alias)

    return GeneratedKeyInfo(
      localKeyAlias: alias,
      publicKeySpkiB64: spkiB64,
      keyProtectionLevel: level,
      proofNonce: nonce,
      proofSignatureB64: rawSig.base64EncodedString()
    )
  }

  static func bindCredentialId(localKeyAlias: String, credentialId: String) -> Bool {
    guard loadPrivateKey(alias: localKeyAlias) != nil else { return false }
    let defaults = UserDefaults.standard
    defaults.set(localKeyAlias, forKey: keyAliasForCredPrefix + credentialId)
    defaults.set(credentialId, forKey: keyActiveCredentialId)
    return true
  }

  static func getStatus(credentialId: String?) -> [String: Any?] {
    let defaults = UserDefaults.standard
    let targetCred = (credentialId?.isEmpty == false ? credentialId : nil) ?? defaults.string(forKey: keyActiveCredentialId)
    guard let credId = targetCred,
          let alias = defaults.string(forKey: keyAliasForCredPrefix + credId),
          loadPrivateKey(alias: alias) != nil
    else {
      return [
        "exists": false,
        "credentialId": nil,
        "localKeyAlias": nil,
        "keyProtectionLevel": "unknown",
        "counter": 0,
        "isArmed": false,
        "armedUntilEpochMs": nil,
      ]
    }
    return [
      "exists": true,
      "credentialId": credId,
      "localKeyAlias": alias,
      "keyProtectionLevel": defaults.string(forKey: keyLevelForAliasPrefix + alias) ?? "unknown",
      "counter": defaults.integer(forKey: keyCounterForAliasPrefix + alias),
      "isArmed": false,
      "armedUntilEpochMs": nil,
    ]
  }

  static func deleteCredential(credentialId: String?, explicitAlias: String?) -> Bool {
    let defaults = UserDefaults.standard
    let resolvedCred = (credentialId?.isEmpty == false ? credentialId : nil) ?? defaults.string(forKey: keyActiveCredentialId)
    let alias = (explicitAlias?.isEmpty == false ? explicitAlias : nil)
      ?? resolvedCred.flatMap { defaults.string(forKey: keyAliasForCredPrefix + $0) }

    var removed = false
    if let alias {
      let query: [String: Any] = [
        kSecClass as String: kSecClassKey,
        kSecAttrApplicationTag as String: Data((tagPrefix + alias).utf8),
        kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      ]
      let status = SecItemDelete(query as CFDictionary)
      if status == errSecSuccess {
        removed = true
      }
      defaults.removeObject(forKey: keyLevelForAliasPrefix + alias)
      defaults.removeObject(forKey: keyCounterForAliasPrefix + alias)
    }
    if let cred = resolvedCred {
      defaults.removeObject(forKey: keyAliasForCredPrefix + cred)
      if defaults.string(forKey: keyActiveCredentialId) == cred {
        defaults.removeObject(forKey: keyActiveCredentialId)
      }
      removed = true
    }
    return removed
  }

  private static func createP256Key(alias: String) throws -> (SecKey, String) {
    let tagData = Data((tagPrefix + alias).utf8)
    let access = SecAccessControlCreateWithFlags(
      kCFAllocatorDefault,
      kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      supportsSecureEnclave ? [.privateKeyUsage] : [],
      nil
    )

    if supportsSecureEnclave, let access {
      let seAttrs: [String: Any] = [
        kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
        kSecAttrKeySizeInBits as String: 256,
        kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
        kSecPrivateKeyAttrs as String: [
          kSecAttrIsPermanent as String: true,
          kSecAttrApplicationTag as String: tagData,
          kSecAttrAccessControl as String: access,
        ],
      ]
      var error: Unmanaged<CFError>?
      if let key = SecKeyCreateRandomKey(seAttrs as CFDictionary, &error) {
        return (key, "secure_enclave")
      }
    }

    let swAttrs: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: tagData,
        kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      ],
    ]
    var error: Unmanaged<CFError>?
    guard let key = SecKeyCreateRandomKey(swAttrs as CFDictionary, &error) else {
      let msg = error?.takeRetainedValue().localizedDescription ?? "SecKeyCreateRandomKey failed."
      throw NSError(domain: "PulseFitNfc", code: 1004, userInfo: [NSLocalizedDescriptionKey: msg])
    }
    return (key, "keychain_software")
  }

  private static func loadPrivateKey(alias: String) -> SecKey? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: Data((tagPrefix + alias).utf8),
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecReturnRef as String: true,
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    guard status == errSecSuccess else { return nil }
    return (item as! SecKey)
  }

  private static func signRawP1363(privateKey: SecKey, message: Data) throws -> Data {
    var error: Unmanaged<CFError>?
    guard let der = SecKeyCreateSignature(
      privateKey,
      .ecdsaSignatureMessageX962SHA256,
      message as CFData,
      &error
    ) as Data? else {
      let msg = error?.takeRetainedValue().localizedDescription ?? "ECDSA signing failed."
      throw NSError(domain: "PulseFitNfc", code: 1005, userInfo: [NSLocalizedDescriptionKey: msg])
    }
    return try derToRawP1363(der, componentLen: 32)
  }

  /// Convert ASN.1 DER ECDSA signature to fixed 64-byte IEEE P1363 (r || s).
  private static func derToRawP1363(_ der: Data, componentLen: Int = 32) throws -> Data {
    let bytes = [UInt8](der)
    guard bytes.count >= 8, bytes[0] == 0x30 else {
      throw NSError(domain: "PulseFitNfc", code: 1006, userInfo: [NSLocalizedDescriptionKey: "Invalid DER signature header."])
    }
    var offset = 1
    let seqLen = Int(bytes[offset])
    offset += 1
    if (seqLen & 0x80) != 0 {
      offset += (seqLen & 0x7F)
    }
    guard offset < bytes.count, bytes[offset] == 0x02 else {
      throw NSError(domain: "PulseFitNfc", code: 1007, userInfo: [NSLocalizedDescriptionKey: "Missing DER INTEGER tag for r."])
    }
    offset += 1
    let rLen = Int(bytes[offset])
    offset += 1
    let rSlice = Array(bytes[offset..<(offset + rLen)])
    offset += rLen

    guard offset < bytes.count, bytes[offset] == 0x02 else {
      throw NSError(domain: "PulseFitNfc", code: 1008, userInfo: [NSLocalizedDescriptionKey: "Missing DER INTEGER tag for s."])
    }
    offset += 1
    let sLen = Int(bytes[offset])
    offset += 1
    let sSlice = Array(bytes[offset..<(offset + sLen)])

    var out = [UInt8](repeating: 0, count: componentLen * 2)
    try copyUnsignedBigEndian(rSlice, into: &out, destOffset: 0, len: componentLen)
    try copyUnsignedBigEndian(sSlice, into: &out, destOffset: componentLen, len: componentLen)
    return Data(out)
  }

  private static func copyUnsignedBigEndian(_ src: [UInt8], into dst: inout [UInt8], destOffset: Int, len: Int) throws {
    var start = 0
    while start < src.count - 1 && src[start] == 0 {
      start += 1
    }
    let sigLen = src.count - start
    guard sigLen <= len else {
      throw NSError(domain: "PulseFitNfc", code: 1009, userInfo: [NSLocalizedDescriptionKey: "ECDSA component exceeds \(len) bytes."])
    }
    for i in 0..<sigLen {
      dst[destOffset + (len - sigLen) + i] = src[start + i]
    }
  }
}
