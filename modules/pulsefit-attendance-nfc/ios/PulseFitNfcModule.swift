import ExpoModulesCore
import Foundation
import UIKit

public class PulseFitNfcModule: Module {
  private lazy var reader = PulseFitNfcReader { [weak self] event in
    self?.sendEvent("onReaderStateEvent", event)
  }
  private var backgroundObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("PulseFitAttendanceNfc")

    Events("onPresentationEvent", "onReaderStateEvent")

    OnCreate {
      self.backgroundObserver = NotificationCenter.default.addObserver(
        forName: UIApplication.didEnterBackgroundNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.reader.stopSession(emitStop: true)
      }
    }

    OnDestroy {
      if let observer = self.backgroundObserver {
        NotificationCenter.default.removeObserver(observer)
        self.backgroundObserver = nil
      }
      self.reader.stopSession(emitStop: false)
    }

    AsyncFunction("getCapabilities") { () -> [String: Any?] in
      let canRead = PulseFitNfcReader.isReadingAvailable
      // iPhone NFC card emulation (CoreNFC.CardSession) requires Apple's restricted
      // com.apple.developer.nfc.hce entitlement + regional approval. Reported honestly.
      return [
        "platform": "ios",
        "nativeModuleAvailable": true,
        "hasNfcHardware": canRead,
        "isNfcEnabled": canRead,
        "canReadIso7816": canRead,
        "canPresentCredential": false,
        "readerBlockReason": canRead ? nil : "HARDWARE_UNSUPPORTED",
        "presenterBlockReason": "IOS_HCE_ENTITLEMENT_REQUIRED",
        "aid": PulseFitApduProtocol.defaultAidHex,
        "protocolVersion": Int(PulseFitApduProtocol.protocolVersionV1),
        "supportsStrongBoxOrSecureEnclave": PulseFitSecureCredential.supportsSecureEnclave,
        "iosCardSessionEntitled": false,
      ]
    }

    AsyncFunction("isNfcAvailable") { () -> Bool in
      PulseFitNfcReader.isReadingAvailable
    }

    AsyncFunction("isNfcEnabled") { () -> Bool in
      // iOS does not expose a separate user toggle for Core NFC hardware.
      PulseFitNfcReader.isReadingAvailable
    }

    AsyncFunction("enrollCredential") { (options: [String: Any], promise: Promise) in
      let userId = (options["userId"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      let gymId = (options["gymId"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      let deviceIdentifier = (options["deviceIdentifier"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      let proofNonce = options["proofNonce"] as? String

      guard !userId.isEmpty, !gymId.isEmpty, !deviceIdentifier.isEmpty else {
        promise.reject("INVALID_ARGUMENT", "userId, gymId, and deviceIdentifier are required.")
        return
      }
      do {
        let generated = try PulseFitSecureCredential.generateAndSignEnrollment(
          userId: userId,
          gymId: gymId,
          deviceIdentifier: deviceIdentifier,
          providedNonce: proofNonce
        )
        promise.resolve([
          "localKeyAlias": generated.localKeyAlias,
          "publicKeySpkiB64": generated.publicKeySpkiB64,
          "keyProtectionLevel": generated.keyProtectionLevel,
          "proofNonce": generated.proofNonce,
          "proofSignatureB64": generated.proofSignatureB64,
          "nfcPresentmentCapable": false,
        ])
      } catch {
        promise.reject("KEY_GENERATION_FAILED", error.localizedDescription)
      }
    }

    AsyncFunction("bindEnrolledCredential") { (localKeyAlias: String, credentialId: String) -> Bool in
      PulseFitSecureCredential.bindCredentialId(localKeyAlias: localKeyAlias, credentialId: credentialId)
    }

    AsyncFunction("startCredentialPresentation") { (_: [String: Any], promise: Promise) in
      promise.reject(
        "IOS_HCE_ENTITLEMENT_REQUIRED",
        "iPhone NFC card emulation requires Apple's restricted com.apple.developer.nfc.hce entitlement and regional approval. Use dynamic single-use QR instead."
      )
    }

    AsyncFunction("stopCredentialPresentation") { () -> Bool in
      false
    }

    AsyncFunction("startReaderSession") { (challenge: [String: Any], promise: Promise) in
      guard
        let challengeStr = challenge["challengeId"] as? String,
        let challengeId = UUID(uuidString: challengeStr),
        let nonceB64 = challenge["nonceB64"] as? String,
        let nonce = Data(base64Encoded: nonceB64),
        nonce.count == 32,
        let expiresNum = challenge["expiresAtEpochSec"] as? NSNumber,
        let ctxHex = challenge["readerContextHashHex"] as? String,
        let ctxHash = PulseFitApduProtocol.hexToData(ctxHex),
        ctxHash.count == 8
      else {
        promise.reject("INVALID_ARGUMENT", "Invalid NFC challenge payload.")
        return
      }

      let actionCode = UInt8((challenge["actionCode"] as? NSNumber)?.intValue ?? 0)
      let version = UInt8((challenge["protocolVersion"] as? NSNumber)?.intValue ?? 1)
      let aidHex = (challenge["aid"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? PulseFitApduProtocol.defaultAidHex
      guard let aidData = PulseFitApduProtocol.hexToData(aidHex) else {
        promise.reject("INVALID_ARGUMENT", "Invalid AID hex string.")
        return
      }
      let prompt = (challenge["promptMessage"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        ?? "Hold member's Android phone near the top of your iPhone."

      let params = PulseFitNfcReader.ChallengeParams(
        challengeId: challengeId,
        nonce: nonce,
        expiresEpochSec: expiresNum.uint64Value,
        readerContextHash8: ctxHash,
        actionCode: actionCode,
        protocolVersion: version,
        aidData: aidData,
        promptMessage: prompt
      )
      self.reader.startChallengeSession(
        params: params,
        onSuccess: { result in promise.resolve(result) },
        onError: { code, message in promise.reject(code, message) }
      )
    }

    AsyncFunction("stopReaderSession") { () -> Bool in
      self.reader.stopSession(emitStop: true)
    }

    AsyncFunction("exchangeApdu") { (commandHex: String, aid: String?, _: Double?, promise: Promise) in
      guard let cmdData = PulseFitApduProtocol.hexToData(commandHex) else {
        promise.reject("INVALID_ARGUMENT", "Invalid APDU hex string.")
        return
      }
      let aidData = aid.flatMap { $0.isEmpty ? nil : PulseFitApduProtocol.hexToData($0) }
      self.reader.exchangeRawApdu(
        commandData: cmdData,
        aidData: aidData,
        onSuccess: { result in promise.resolve(result) },
        onError: { code, message in promise.reject(code, message) }
      )
    }

    AsyncFunction("getCredentialStatus") { (credentialId: String?) -> [String: Any?] in
      PulseFitSecureCredential.getStatus(credentialId: credentialId)
    }

    AsyncFunction("revokeCredential") { (credentialId: String?, localKeyAlias: String?) -> Bool in
      PulseFitSecureCredential.deleteCredential(credentialId: credentialId, explicitAlias: localKeyAlias)
    }

    AsyncFunction("openNfcSettings") { () -> Bool in
      // iOS provides no NFC toggle in Settings; never use private prefs: URLs.
      false
    }
  }
}
