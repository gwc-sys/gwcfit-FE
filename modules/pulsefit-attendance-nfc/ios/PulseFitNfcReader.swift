import Foundation
#if canImport(CoreNFC)
import CoreNFC
#endif

internal final class PulseFitNfcReader: NSObject {
  struct ChallengeParams {
    let challengeId: UUID
    let nonce: Data
    let expiresEpochSec: UInt64
    let readerContextHash8: Data
    let actionCode: UInt8
    let protocolVersion: UInt8
    let aidData: Data
    let promptMessage: String
  }

  private enum Mode {
    case challenge(ChallengeParams)
    case rawApdu(command: Data, aidData: Data?)
  }

  private let onStateEvent: ([String: Any]) -> Void
  private let lock = NSLock()
  private var mode: Mode?
  private var onSuccess: (([String: Any]) -> Void)?
  private var onError: ((String, String) -> Void)?
  private var settled = true

  #if canImport(CoreNFC)
  private var session: NFCTagReaderSession?
  #endif

  init(onStateEvent: @escaping ([String: Any]) -> Void) {
    self.onStateEvent = onStateEvent
    super.init()
  }

  static var isReadingAvailable: Bool {
    #if canImport(CoreNFC) && !targetEnvironment(simulator)
    return NFCTagReaderSession.readingAvailable
    #else
    return false
    #endif
  }

  func startChallengeSession(
    params: ChallengeParams,
    onSuccess: @escaping ([String: Any]) -> Void,
    onError: @escaping (String, String) -> Void
  ) {
    #if canImport(CoreNFC) && !targetEnvironment(simulator)
    guard NFCTagReaderSession.readingAvailable else {
      onError("NFC_UNAVAILABLE", "Core NFC ISO 7816 reading is not supported on this iPhone.")
      return
    }
    stopSession(emitStop: false)

    lock.lock()
    self.mode = .challenge(params)
    self.onSuccess = onSuccess
    self.onError = onError
    self.settled = false
    lock.unlock()

    guard let newSession = NFCTagReaderSession(pollingOption: [.iso14443], delegate: self, queue: nil) else {
      finishError(code: "NFC_UNAVAILABLE", message: "Unable to create Core NFC tag reader session.")
      return
    }
    newSession.alertMessage = params.promptMessage
    lock.lock()
    self.session = newSession
    lock.unlock()
    newSession.begin()
    emit("started")
    #else
    onError("NFC_UNAVAILABLE", "Core NFC reading requires a physical iPhone with NFC hardware.")
    #endif
  }

  func exchangeRawApdu(
    commandData: Data,
    aidData: Data?,
    onSuccess: @escaping ([String: Any]) -> Void,
    onError: @escaping (String, String) -> Void
  ) {
    #if canImport(CoreNFC) && !targetEnvironment(simulator)
    guard NFCTagReaderSession.readingAvailable else {
      onError("NFC_UNAVAILABLE", "Core NFC reading is not supported on this device.")
      return
    }
    stopSession(emitStop: false)

    lock.lock()
    self.mode = .rawApdu(command: commandData, aidData: aidData)
    self.onSuccess = onSuccess
    self.onError = onError
    self.settled = false
    lock.unlock()

    guard let newSession = NFCTagReaderSession(pollingOption: [.iso14443], delegate: self, queue: nil) else {
      finishError(code: "NFC_UNAVAILABLE", message: "Unable to create Core NFC session.")
      return
    }
    newSession.alertMessage = "Hold member's Android phone near the top of your iPhone."
    lock.lock()
    self.session = newSession
    lock.unlock()
    newSession.begin()
    #else
    onError("NFC_UNAVAILABLE", "Core NFC requires a physical iPhone.")
    #endif
  }

  @discardableResult
  func stopSession(emitStop: Bool = true) -> Bool {
    #if canImport(CoreNFC)
    lock.lock()
    let activeSession = self.session
    let wasActive = !self.settled
    let errCb = self.onError
    self.session = nil
    self.mode = nil
    self.onSuccess = nil
    self.onError = nil
    self.settled = true
    lock.unlock()

    activeSession?.invalidate()
    if wasActive {
      errCb?("SESSION_CANCELLED", "NFC reader session was stopped.")
      if emitStop {
        emit("stopped")
      }
      return true
    }
    return false
    #else
    return false
    #endif
  }

  private func finishSuccess(_ result: [String: Any], alertMessage: String? = nil) {
    #if canImport(CoreNFC)
    lock.lock()
    guard !self.settled else {
      lock.unlock()
      return
    }
    self.settled = true
    let activeSession = self.session
    let cb = self.onSuccess
    self.session = nil
    self.mode = nil
    self.onSuccess = nil
    self.onError = nil
    lock.unlock()

    if let alertMessage {
      activeSession?.alertMessage = alertMessage
    }
    activeSession?.invalidate()
    emit("proof_read")
    cb?(result)
    #endif
  }

  private func finishError(code: String, message: String, invalidateSheet: Bool = true) {
    #if canImport(CoreNFC)
    lock.lock()
    guard !self.settled else {
      lock.unlock()
      return
    }
    self.settled = true
    let activeSession = self.session
    let cb = self.onError
    self.session = nil
    self.mode = nil
    self.onSuccess = nil
    self.onError = nil
    lock.unlock()

    if invalidateSheet {
      activeSession?.invalidate(errorMessage: message)
    }
    emit("error", code: code, message: message)
    cb?(code, message)
    #else
    lock.lock()
    let cb = self.onError
    self.onError = nil
    self.settled = true
    lock.unlock()
    cb?(code, message)
    #endif
  }

  private func emit(_ type: String, code: String? = nil, message: String? = nil) {
    var payload: [String: Any] = [
      "type": type,
      "timestampMs": Int(Date().timeIntervalSince1970 * 1000),
    ]
    if let code { payload["code"] = code }
    if let message { payload["message"] = message }
    onStateEvent(payload)
  }
}

#if canImport(CoreNFC) && !targetEnvironment(simulator)
extension PulseFitNfcReader: NFCTagReaderSessionDelegate {
  func tagReaderSessionDidBecomeActive(_ session: NFCTagReaderSession) {
    // Session active and polling for ISO 14443-4 Android HCE tags.
  }

  func tagReaderSession(_ session: NFCTagReaderSession, didInvalidateWithError error: Error) {
    let nsError = error as NSError
    if nsError.domain == NFCErrorDomain, let nfcCode = NFCReaderError.Code(rawValue: nsError.code) {
      switch nfcCode {
      case .readerSessionInvalidationErrorUserCanceled:
        finishError(code: "SESSION_CANCELLED", message: "NFC scan cancelled.", invalidateSheet: false)
        return
      case .readerSessionInvalidationErrorSessionTimeout:
        finishError(code: "SESSION_TIMEOUT", message: "NFC scan timed out waiting for a member phone.", invalidateSheet: false)
        return
      case .readerTransceiveErrorTagConnectionLost:
        finishError(code: "TAG_LOST", message: "Phones moved apart before NFC exchange finished.", invalidateSheet: false)
        return
      default:
        break
      }
    }
    finishError(code: "IO_ERROR", message: error.localizedDescription, invalidateSheet: false)
  }

  func tagReaderSession(_ session: NFCTagReaderSession, didDetect tags: [NFCTag]) {
    guard let first = tags.first else { return }
    emit("tag_discovered")
    guard case let .iso7816(isoTag) = first else {
      finishError(code: "PROTOCOL_ERROR", message: "Tapped device does not support ISO 7816-4 NFC.")
      return
    }

    lock.lock()
    let currentMode = self.mode
    lock.unlock()
    guard let currentMode else { return }

    let started = ProcessInfo.processInfo.systemUptime
    session.connect(to: first) { [weak self] connectError in
      guard let self else { return }
      if let connectError {
        self.finishError(code: "TAG_LOST", message: connectError.localizedDescription)
        return
      }
      switch currentMode {
      case .challenge(let params):
        self.runChallengeExchange(tag: isoTag, params: params, startedUptime: started)
      case .rawApdu(let cmdData, let aidData):
        self.runRawApduExchange(tag: isoTag, commandData: cmdData, aidData: aidData, startedUptime: started)
      }
    }
  }

  private func runChallengeExchange(tag: NFCISO7816Tag, params: ChallengeParams, startedUptime: TimeInterval) {
    let selectApdu = NFCISO7816APDU(
      instructionClass: PulseFitApduProtocol.claIso,
      instructionCode: PulseFitApduProtocol.insSelect,
      p1Parameter: PulseFitApduProtocol.p1SelectByName,
      p2Parameter: PulseFitApduProtocol.p2FirstOrOnly,
      data: params.aidData,
      expectedResponseLength: 256
    )

    tag.sendCommand(apdu: selectApdu) { [weak self] selectData, sw1, sw2, err in
      guard let self else { return }
      if let err {
        self.finishError(code: "TAG_LOST", message: err.localizedDescription)
        return
      }
      let selectSw = PulseFitApduProtocol.statusWordHex(sw1: sw1, sw2: sw2)
      guard selectSw == "9000" else {
        let mapped = PulseFitApduProtocol.mapStatusWord(selectSw, isSelect: true)
        self.finishError(code: mapped.code, message: mapped.message)
        return
      }
      guard let selectResp = PulseFitApduProtocol.parseSelectResponse(selectData) else {
        self.finishError(code: "PROTOCOL_ERROR", message: "Malformed SELECT response (\(selectData.count) bytes).")
        return
      }
      guard params.protocolVersion >= selectResp.minVersion && params.protocolVersion <= selectResp.maxVersion else {
        self.finishError(code: "PROTOCOL_ERROR", message: "Incompatible member pass NFC protocol version.")
        return
      }
      guard (selectResp.flags & PulseFitApduProtocol.flagArmed) != 0 else {
        self.finishError(code: "CREDENTIAL_NOT_ARMED", message: "Ask the member to arm their PulseFit Pass before tapping.")
        return
      }
      guard let signPayload = PulseFitApduProtocol.buildSignChallengePayload(
        challengeId: params.challengeId,
        nonce: params.nonce,
        expiresEpochSec: params.expiresEpochSec,
        readerContextHash8: params.readerContextHash8,
        actionCode: params.actionCode
      ) else {
        self.finishError(code: "INVALID_ARGUMENT", message: "Invalid challenge fields for SIGN CHALLENGE APDU.")
        return
      }

      let signApdu = NFCISO7816APDU(
        instructionClass: PulseFitApduProtocol.claProprietary,
        instructionCode: PulseFitApduProtocol.insSignChallenge,
        p1Parameter: params.protocolVersion,
        p2Parameter: params.actionCode,
        data: signPayload,
        expectedResponseLength: 256
      )

      tag.sendCommand(apdu: signApdu) { [weak self] signData, sSw1, sSw2, sErr in
        guard let self else { return }
        if let sErr {
          self.finishError(code: "TAG_LOST", message: sErr.localizedDescription)
          return
        }
        let elapsedMs = max(0, Int((ProcessInfo.processInfo.systemUptime - startedUptime) * 1000))
        let signSw = PulseFitApduProtocol.statusWordHex(sw1: sSw1, sw2: sSw2)
        guard signSw == "9000" else {
          let mapped = PulseFitApduProtocol.mapStatusWord(signSw, isSelect: false)
          self.finishError(code: mapped.code, message: mapped.message)
          return
        }
        guard let signResp = PulseFitApduProtocol.parseSignChallengeResponse(signData) else {
          self.finishError(code: "PROTOCOL_ERROR", message: "Malformed SIGN CHALLENGE response (\(signData.count) bytes).")
          return
        }
        guard signResp.credentialId == selectResp.credentialId else {
          self.finishError(code: "PROTOCOL_ERROR", message: "Signed credential ID did not match SELECT response.")
          return
        }

        self.finishSuccess(
          [
            "protocolVersion": Int(signResp.version),
            "keyAlgorithm": Int(signResp.keyAlgorithm),
            "credentialId": signResp.credentialId.uuidString.lowercased(),
            "challengeId": params.challengeId.uuidString.lowercased(),
            "actionCode": Int(params.actionCode),
            "counter": Int(signResp.counter),
            "signatureRawB64": signResp.signatureRaw.base64EncodedString(),
            "rfExchangeMs": elapsedMs,
            "selectFlags": Int(selectResp.flags),
          ],
          alertMessage: "Pass read — verifying with PulseFit..."
        )
      }
    }
  }

  private func runRawApduExchange(tag: NFCISO7816Tag, commandData: Data, aidData: Data?, startedUptime: TimeInterval) {
    let sendRaw = {
      guard let rawApdu = NFCISO7816APDU(data: commandData) else {
        self.finishError(code: "INVALID_ARGUMENT", message: "Invalid ISO 7816 APDU command bytes.")
        return
      }
      tag.sendCommand(apdu: rawApdu) { data, sw1, sw2, err in
        if let err {
          self.finishError(code: "IO_ERROR", message: err.localizedDescription)
          return
        }
        let elapsedMs = max(0, Int((ProcessInfo.processInfo.systemUptime - startedUptime) * 1000))
        self.finishSuccess([
          "responseHex": PulseFitApduProtocol.dataToHex(data),
          "statusWordHex": PulseFitApduProtocol.statusWordHex(sw1: sw1, sw2: sw2),
          "elapsedMs": elapsedMs,
        ])
      }
    }

    if let aidData {
      let selectApdu = NFCISO7816APDU(
        instructionClass: PulseFitApduProtocol.claIso,
        instructionCode: PulseFitApduProtocol.insSelect,
        p1Parameter: PulseFitApduProtocol.p1SelectByName,
        p2Parameter: PulseFitApduProtocol.p2FirstOrOnly,
        data: aidData,
        expectedResponseLength: 256
      )
      tag.sendCommand(apdu: selectApdu) { _, sw1, sw2, err in
        if let err {
          self.finishError(code: "TAG_LOST", message: err.localizedDescription)
          return
        }
        let sw = PulseFitApduProtocol.statusWordHex(sw1: sw1, sw2: sw2)
        guard sw == "9000" else {
          let mapped = PulseFitApduProtocol.mapStatusWord(sw, isSelect: true)
          self.finishError(code: mapped.code, message: mapped.message)
          return
        }
        sendRaw()
      }
    } else {
      sendRaw()
    }
  }
}
#endif
