import Foundation

internal enum PulseFitApduProtocol {
  static let defaultAidHex = "F0504647594D41545401"
  static let protocolVersionV1: UInt8 = 0x01
  static let keyAlgEcdsaP256Sha256: UInt8 = 0x01

  static let claIso: UInt8 = 0x00
  static let insSelect: UInt8 = 0xA4
  static let p1SelectByName: UInt8 = 0x04
  static let p2FirstOrOnly: UInt8 = 0x00

  static let claProprietary: UInt8 = 0x80
  static let insSignChallenge: UInt8 = 0x20

  static let flagArmed: UInt8 = 0x01
  static let flagHardwareKey: UInt8 = 0x02
  static let flagDeviceUnlocked: UInt8 = 0x04

  static let selectResponseDataLen = 21
  static let signRequestDataLen = 65
  static let signResponseDataLen = 86
  static let transcriptV1Len = 105

  private static let domainSeparatorV1 = Data("PULSEFIT-ATT-NFC-V1".utf8)
  private static let enrollPrefixV1 = Data("PULSEFIT-ENROLL-V1:".utf8)

  struct SelectResponse {
    let minVersion: UInt8
    let maxVersion: UInt8
    let flags: UInt8
    let keyAlgorithm: UInt8
    let credentialId: UUID
    let reserved: UInt8
  }

  struct SignChallengeResponse {
    let version: UInt8
    let keyAlgorithm: UInt8
    let credentialId: UUID
    let counter: UInt32
    let signatureRaw: Data
  }

  static func hexToData(_ hex: String) -> Data? {
    let clean = hex.replacingOccurrences(of: "\\s+", with: "", options: .regularExpression)
    guard clean.count % 2 == 0 else { return nil }
    var data = Data(capacity: clean.count / 2)
    var index = clean.startIndex
    while index < clean.endIndex {
      let nextIndex = clean.index(index, offsetBy: 2)
      guard let byte = UInt8(clean[index..<nextIndex], radix: 16) else { return nil }
      data.append(byte)
      index = nextIndex
    }
    return data
  }

  static func dataToHex(_ data: Data) -> String {
    data.map { String(format: "%02X", $0) }.joined()
  }

  static func uuidToData(_ uuid: UUID) -> Data {
    var raw = uuid.uuid
    return withUnsafeBytes(of: &raw) { Data($0) }
  }

  static func dataToUuid(_ data: Data, offset: Int = 0) -> UUID? {
    guard offset >= 0, offset + 16 <= data.count else { return nil }
    let bytes = [UInt8](data[offset..<(offset + 16)])
    let tuple: uuid_t = (
      bytes[0], bytes[1], bytes[2], bytes[3],
      bytes[4], bytes[5], bytes[6], bytes[7],
      bytes[8], bytes[9], bytes[10], bytes[11],
      bytes[12], bytes[13], bytes[14], bytes[15]
    )
    return UUID(uuid: tuple)
  }

  static func statusWordHex(sw1: UInt8, sw2: UInt8) -> String {
    String(format: "%02X%02X", sw1, sw2)
  }

  static func buildSignChallengePayload(
    challengeId: UUID,
    nonce: Data,
    expiresEpochSec: UInt64,
    readerContextHash8: Data,
    actionCode: UInt8
  ) -> Data? {
    guard nonce.count == 32, readerContextHash8.count == 8, actionCode <= 2 else { return nil }
    var payload = Data(capacity: signRequestDataLen)
    payload.append(uuidToData(challengeId))
    payload.append(nonce)
    var expBE = expiresEpochSec.bigEndian
    withUnsafeBytes(of: &expBE) { payload.append(contentsOf: $0) }
    payload.append(readerContextHash8)
    payload.append(actionCode)
    return payload
  }

  static func parseSelectResponse(_ data: Data) -> SelectResponse? {
    guard data.count == selectResponseDataLen, let credId = dataToUuid(data, offset: 4) else {
      return nil
    }
    return SelectResponse(
      minVersion: data[0],
      maxVersion: data[1],
      flags: data[2],
      keyAlgorithm: data[3],
      credentialId: credId,
      reserved: data[20]
    )
  }

  static func parseSignChallengeResponse(_ data: Data) -> SignChallengeResponse? {
    guard data.count == signResponseDataLen, let credId = dataToUuid(data, offset: 2) else {
      return nil
    }
    let b0 = UInt32(data[18]) << 24
    let b1 = UInt32(data[19]) << 16
    let b2 = UInt32(data[20]) << 8
    let b3 = UInt32(data[21])
    let counter = b0 | b1 | b2 | b3
    let sig = Data(data[22..<86])
    return SignChallengeResponse(
      version: data[0],
      keyAlgorithm: data[1],
      credentialId: credId,
      counter: counter,
      signatureRaw: sig
    )
  }

  /// Canonical 105-byte signed transcript matching Python & Kotlin byte-for-byte.
  static func buildTranscriptV1(
    version: UInt8,
    credentialId: UUID,
    challengeId: UUID,
    nonce: Data,
    expiresEpochSec: UInt64,
    readerContextHash8: Data,
    actionCode: UInt8,
    counter: UInt32
  ) -> Data? {
    guard version == protocolVersionV1, nonce.count == 32, readerContextHash8.count == 8, actionCode <= 2 else {
      return nil
    }
    var out = Data(capacity: transcriptV1Len)
    out.append(domainSeparatorV1)
    out.append(version)
    out.append(uuidToData(credentialId))
    out.append(uuidToData(challengeId))
    out.append(nonce)
    var expBE = expiresEpochSec.bigEndian
    withUnsafeBytes(of: &expBE) { out.append(contentsOf: $0) }
    out.append(readerContextHash8)
    out.append(actionCode)
    var ctrBE = counter.bigEndian
    withUnsafeBytes(of: &ctrBE) { out.append(contentsOf: $0) }
    return out
  }

  static func buildEnrollmentProofMessage(
    userId: String,
    gymId: String,
    deviceFingerprintHashHex: String,
    proofNonce: String
  ) -> Data {
    var out = Data(enrollPrefixV1)
    out.append(Data("\(userId)|\(gymId)|\(deviceFingerprintHashHex)|\(proofNonce)".utf8))
    return out
  }

  static func mapStatusWord(_ sw: String, isSelect: Bool) -> (code: String, message: String) {
    switch sw {
    case "6982":
      return ("DEVICE_LOCKED", "Member must unlock their phone before tapping.")
    case "6983":
      return ("CREDENTIAL_NOT_FOUND", "Member NFC pass key is blocked or unavailable.")
    case "6985":
      return ("CREDENTIAL_NOT_ARMED", "Ask the member to open their PulseFit Pass and tap 'Ready to Tap'.")
    case "6A82":
      return (
        "APPLET_NOT_SELECTED",
        isSelect
          ? "PulseFit pass applet not found. Ask the member to open PulseFit on Android or use dynamic QR."
          : "PulseFit pass applet deselected."
      )
    case "6700", "6A86", "6D00", "6E00":
      return ("PROTOCOL_ERROR", "NFC protocol rejected command (SW=\(sw)).")
    default:
      return ("PROTOCOL_ERROR", "Unexpected NFC status word \(sw).")
    }
  }
}
