import Foundation
#if canImport(ActivityKit)
import ActivityKit

@available(iOS 16.2, *)
public struct PulseFitWorkoutAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var activeMode: String
    public var modeLabel: String
    public var nextModeLabel: String
    public var warmupSummary: String
    public var workoutSummary: String
    public var goalSummary: String
    public var activeMetric: String
    public var activeLabel: String
    public var activeShortLabel: String
    public var accentColorHex: String
    public var activePercent: Int
    public var ringFillPercent: Int
    public var activeCurrentFormatted: String
    public var activeTargetFormatted: String
    public var activeRemainingText: String
    public var startedAt: Date
    public var durationDisplay: String
    public var durationGoalDisplay: String
    public var durationPercent: Int
    public var completed: Int
    public var completedGoal: Int
    public var completedPercent: Int
    public var consistency: Int
    public var consistencyGoal: Int
    public var consistencyPercent: Int
    public var caloriesDisplay: String
    public var caloriesGoalDisplay: String
    public var caloriesPercent: Int

    public init(
      activeMode: String = "warmup",
      modeLabel: String = "Warm-Up",
      nextModeLabel: String = "Workout",
      warmupSummary: String = "",
      workoutSummary: String = "",
      goalSummary: String = "",
      activeMetric: String,
      activeLabel: String,
      activeShortLabel: String,
      accentColorHex: String,
      activePercent: Int,
      ringFillPercent: Int,
      activeCurrentFormatted: String,
      activeTargetFormatted: String,
      activeRemainingText: String,
      startedAt: Date,
      durationDisplay: String,
      durationGoalDisplay: String,
      durationPercent: Int,
      completed: Int,
      completedGoal: Int,
      completedPercent: Int,
      consistency: Int,
      consistencyGoal: Int,
      consistencyPercent: Int,
      caloriesDisplay: String,
      caloriesGoalDisplay: String,
      caloriesPercent: Int
    ) {
      self.activeMode = activeMode
      self.modeLabel = modeLabel
      self.nextModeLabel = nextModeLabel
      self.warmupSummary = warmupSummary
      self.workoutSummary = workoutSummary
      self.goalSummary = goalSummary
      self.activeMetric = activeMetric
      self.activeLabel = activeLabel
      self.activeShortLabel = activeShortLabel
      self.accentColorHex = accentColorHex
      self.activePercent = activePercent
      self.ringFillPercent = ringFillPercent
      self.activeCurrentFormatted = activeCurrentFormatted
      self.activeTargetFormatted = activeTargetFormatted
      self.activeRemainingText = activeRemainingText
      self.startedAt = startedAt
      self.durationDisplay = durationDisplay
      self.durationGoalDisplay = durationGoalDisplay
      self.durationPercent = durationPercent
      self.completed = completed
      self.completedGoal = completedGoal
      self.completedPercent = completedPercent
      self.consistency = consistency
      self.consistencyGoal = consistencyGoal
      self.consistencyPercent = consistencyPercent
      self.caloriesDisplay = caloriesDisplay
      self.caloriesGoalDisplay = caloriesGoalDisplay
      self.caloriesPercent = caloriesPercent
    }
  }

  public var workoutName: String

  public init(workoutName: String) {
    self.workoutName = workoutName
  }
}
#endif
