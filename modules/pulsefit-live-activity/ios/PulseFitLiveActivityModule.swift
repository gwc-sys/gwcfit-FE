import ExpoModulesCore
import Foundation
#if canImport(ActivityKit)
import ActivityKit
#endif

public class PulseFitLiveActivityModule: Module {
  private var activeActivityId: String?

  public func definition() -> ModuleDefinition {
    Name("PulseFitLiveActivity")

    Events("onLiveTrackAction")

    AsyncFunction("getCapabilities") { () -> [String: Any?] in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let authInfo = ActivityAuthorizationInfo()
        let enabled = authInfo.areActivitiesEnabled
        let supportsInfo = Bundle.main.object(forInfoDictionaryKey: "NSSupportsLiveActivities") as? Bool ?? false
        let available = enabled && supportsInfo
        return [
          "platform": "ios",
          "nativeModuleAvailable": true,
          "canShowLockScreenLive": available,
          "supportsDynamicIsland": available,
          "reason": available ? nil : (!supportsInfo ? "INFO_PLIST_MISSING" : "LIVE_ACTIVITIES_DISABLED"),
        ]
      }
      #endif
      return [
        "platform": "ios",
        "nativeModuleAvailable": true,
        "canShowLockScreenLive": false,
        "supportsDynamicIsland": false,
        "reason": "IOS_VERSION_UNSUPPORTED",
      ]
    }

    AsyncFunction("startLiveActivity") { (payload: [String: Any]) -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        let workoutName = (payload["workoutName"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "Live Workout"
        let state = Self.parseContentState(from: payload)
        let content = ActivityContent(state: state, staleDate: nil)

        // End any stale prior PulseFit workout activities before starting a new one.
        for existing in Activity<PulseFitWorkoutAttributes>.activities {
          Task { await existing.end(nil, dismissalPolicy: .immediate) }
        }

        do {
          let activity = try Activity<PulseFitWorkoutAttributes>.request(
            attributes: PulseFitWorkoutAttributes(workoutName: workoutName),
            content: content,
            pushType: nil
          )
          self.activeActivityId = activity.id
          return true
        } catch {
          // Fails cleanly when iOS Widget Extension target is not yet embedded in bundle;
          // JS bridge automatically falls back to lock-screen local notification.
          return false
        }
      }
      #endif
      return false
    }

    AsyncFunction("updateLiveActivity") { (payload: [String: Any]) -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let activities = Activity<PulseFitWorkoutAttributes>.activities
        guard let target = activities.first(where: { $0.id == self.activeActivityId }) ?? activities.first else {
          return false
        }
        let state = Self.parseContentState(from: payload)
        let content = ActivityContent(state: state, staleDate: nil)
        Task {
          await target.update(content)
        }
        return true
      }
      #endif
      return false
    }

    AsyncFunction("stopLiveActivity") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let activities = Activity<PulseFitWorkoutAttributes>.activities
        self.activeActivityId = nil
        for activity in activities {
          Task {
            await activity.end(nil, dismissalPolicy: .immediate)
          }
        }
        return true
      }
      #endif
      return false
    }
  }

  #if canImport(ActivityKit)
  @available(iOS 16.2, *)
  private static func parseContentState(from payload: [String: Any]) -> PulseFitWorkoutAttributes.ContentState {
    let startedMs = (payload["startedAtEpochMs"] as? NSNumber)?.doubleValue ?? (Date().timeIntervalSince1970 * 1000)
    return PulseFitWorkoutAttributes.ContentState(
      activeMode: (payload["activeMode"] as? String) ?? "warmup",
      modeLabel: (payload["modeLabel"] as? String) ?? "Warm-Up",
      nextModeLabel: (payload["nextModeLabel"] as? String) ?? "Workout",
      warmupSummary: (payload["warmupSummary"] as? String) ?? "",
      workoutSummary: (payload["workoutSummary"] as? String) ?? "",
      goalSummary: (payload["goalSummary"] as? String) ?? "",
      activeMetric: (payload["activeMetric"] as? String) ?? "duration",
      activeLabel: (payload["activeLabel"] as? String) ?? "Total Duration",
      activeShortLabel: (payload["activeShortLabel"] as? String) ?? "DURATION",
      accentColorHex: (payload["accentColor"] as? String) ?? "#007AFF",
      activePercent: (payload["activePercent"] as? NSNumber)?.intValue ?? 0,
      ringFillPercent: min(100, max(0, (payload["ringFillPercent"] as? NSNumber)?.intValue ?? 0)),
      activeCurrentFormatted: (payload["activeCurrentFormatted"] as? String) ?? "0m",
      activeTargetFormatted: (payload["activeTargetFormatted"] as? String) ?? "3h",
      activeRemainingText: (payload["activeRemainingText"] as? String) ?? "",
      startedAt: Date(timeIntervalSince1970: startedMs / 1000.0),
      durationDisplay: (payload["durationDisplay"] as? String) ?? "0m",
      durationGoalDisplay: (payload["durationGoalDisplay"] as? String) ?? "3h",
      durationPercent: (payload["durationPercent"] as? NSNumber)?.intValue ?? 0,
      completed: (payload["completed"] as? NSNumber)?.intValue ?? 0,
      completedGoal: (payload["completedGoal"] as? NSNumber)?.intValue ?? 5,
      completedPercent: (payload["completedPercent"] as? NSNumber)?.intValue ?? 0,
      consistency: (payload["consistency"] as? NSNumber)?.intValue ?? 0,
      consistencyGoal: (payload["consistencyGoal"] as? NSNumber)?.intValue ?? 80,
      consistencyPercent: (payload["consistencyPercent"] as? NSNumber)?.intValue ?? 0,
      caloriesDisplay: (payload["caloriesDisplay"] as? String) ?? "0",
      caloriesGoalDisplay: (payload["caloriesGoalDisplay"] as? String) ?? "2,000",
      caloriesPercent: (payload["caloriesPercent"] as? NSNumber)?.intValue ?? 0
    )
  }
  #endif
}
