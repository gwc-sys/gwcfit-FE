// Standalone iOS Widget Extension source for PulseFit Lock Screen Live Activity & Dynamic Island.
// Add BOTH this file and `PulseFitWorkoutAttributes.swift` to your iOS Widget Extension target
// in Xcode / EAS (iOS 16.2+, capability: Push Notifications / Live Activities).
// Kept outside the main app pod `source_files` so `@main` does not collide with AppDelegate.

#if canImport(WidgetKit) && canImport(ActivityKit) && canImport(SwiftUI)
import ActivityKit
import SwiftUI
import WidgetKit

@available(iOS 16.2, *)
private func pulseColor(hex: String) -> Color {
  switch hex.uppercased() {
  case "#E91E63": return Color(red: 0.914, green: 0.118, blue: 0.388)
  case "#34C759": return Color(red: 0.204, green: 0.780, blue: 0.349)
  case "#FF3B30": return Color(red: 1.000, green: 0.231, blue: 0.188)
  default: return Color(red: 0.000, green: 0.478, blue: 1.000) // #007AFF
  }
}

@available(iOS 16.2, *)
private func metricSymbol(_ metric: String) -> String {
  switch metric {
  case "completed": return "dumbbell.fill"
  case "consistency": return "chart.line.uptrend.xyaxis"
  case "calories": return "flame.fill"
  default: return "clock.fill"
  }
}

@available(iOS 16.2, *)
private func modeSymbol(_ mode: String, metric: String) -> String {
  switch mode {
  case "warmup": return "flame.fill"
  case "workout": return "dumbbell.fill"
  default: return metricSymbol(metric)
  }
}

@available(iOS 16.2, *)
struct PulseFitWorkoutLiveActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PulseFitWorkoutAttributes.self) { context in
      // Lock Screen / StandBy Live Activity Pill (shows Warm-Up / Workout / Workout Goal + ticking timer + tap to switch)
      let accent = pulseColor(hex: context.state.accentColorHex)
      VStack(alignment: .leading, spacing: 10) {
        HStack(spacing: 12) {
          ZStack {
            Circle()
              .stroke(accent.opacity(0.22), lineWidth: 5)
            Circle()
              .trim(from: 0, to: CGFloat(context.state.ringFillPercent) / 100.0)
              .stroke(accent, style: StrokeStyle(lineWidth: 5, lineCap: .round))
              .rotationEffect(.degrees(-90))
            Text("\(context.state.activePercent)%")
              .font(.system(size: 11, weight: .bold, design: .rounded))
              .monospacedDigit()
          }
          .frame(width: 44, height: 44)

          VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 5) {
              Image(systemName: modeSymbol(context.state.activeMode, metric: context.state.activeMetric))
                .font(.caption2)
                .foregroundColor(accent)
              Text("\(context.attributes.workoutName) • \(context.state.modeLabel)")
                .font(.caption.weight(.semibold))
                .foregroundColor(.secondary)
                .lineLimit(1)
            }
            Text(
              context.state.activeMode == "warmup" && !context.state.warmupSummary.isEmpty
                ? context.state.warmupSummary
                : context.state.activeMode == "workout" && !context.state.workoutSummary.isEmpty
                  ? context.state.workoutSummary
                  : !context.state.goalSummary.isEmpty
                    ? context.state.goalSummary
                    : "\(context.state.activeCurrentFormatted) / \(context.state.activeTargetFormatted)"
            )
              .font(.subheadline.weight(.bold))
              .monospacedDigit()
              .lineLimit(1)
          }

          Spacer()

          VStack(alignment: .trailing, spacing: 3) {
            Text(context.state.startedAt, style: .timer)
              .font(.subheadline.weight(.bold))
              .monospacedDigit()
              .foregroundColor(accent)
            if let switchUrl = URL(string: "pulsefit://live-track/next") {
              Link(destination: switchUrl) {
                Text("Next: \(context.state.nextModeLabel)")
                  .font(.system(size: 10, weight: .bold))
                  .foregroundColor(accent)
                  .padding(.horizontal, 7)
                  .padding(.vertical, 2)
                  .background(accent.opacity(0.16))
                  .clipShape(Capsule())
              }
            }
          }
        }

        // 3-Mode Dynamic Pill Strip: Warm-Up | Workout | Workout Goal
        HStack(spacing: 8) {
          miniStat("Warm-Up", context.state.warmupSummary.isEmpty ? "Ready" : context.state.warmupSummary, Color(red: 1.0, green: 0.231, blue: 0.188), active: context.state.activeMode == "warmup")
          miniStat("Workout", context.state.workoutSummary.isEmpty ? "\(context.state.completed)/\(context.state.completedGoal)" : context.state.workoutSummary, Color(red: 0.914, green: 0.118, blue: 0.388), active: context.state.activeMode == "workout")
          miniStat("Goal", context.state.durationDisplay, Color(red: 0.0, green: 0.478, blue: 1.0), active: context.state.activeMode == "goal")
        }
      }
      .padding(14)
      .activityBackgroundTint(Color(.systemBackground).opacity(0.92))
      .widgetURL(URL(string: "pulsefit://live-track/next"))
    } dynamicIsland: { context in
      let accent = pulseColor(hex: context.state.accentColorHex)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          HStack(spacing: 5) {
            Image(systemName: modeSymbol(context.state.activeMode, metric: context.state.activeMetric))
              .foregroundColor(accent)
            Text(context.state.modeLabel)
              .font(.caption.weight(.bold))
              .foregroundColor(accent)
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(context.state.startedAt, style: .timer)
            .font(.subheadline.weight(.bold))
            .monospacedDigit()
            .foregroundColor(.white)
        }
        DynamicIslandExpandedRegion(.center) {
          Text(context.state.activeRemainingText.isEmpty ? "\(context.state.activeLabel): \(context.state.activeCurrentFormatted)" : context.state.activeRemainingText)
            .font(.caption.weight(.semibold))
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.bottom) {
          HStack(spacing: 8) {
            miniStat("Warm-Up", context.state.activeMode == "warmup" ? "Active" : "View", Color(red: 1.0, green: 0.231, blue: 0.188), active: context.state.activeMode == "warmup")
            miniStat("Workout", context.state.activeMode == "workout" ? "Active" : "\(context.state.completed)/\(context.state.completedGoal)", Color(red: 0.914, green: 0.118, blue: 0.388), active: context.state.activeMode == "workout")
            miniStat("Goal", context.state.durationDisplay, Color(red: 0.0, green: 0.478, blue: 1.0), active: context.state.activeMode == "goal")
          }
        }
      } compactLeading: {
        HStack(spacing: 4) {
          Image(systemName: modeSymbol(context.state.activeMode, metric: context.state.activeMetric))
            .foregroundColor(accent)
          Text(context.state.activeMode == "warmup" ? "Warm" : context.state.activeMode == "workout" ? "Work" : "Goal")
            .font(.caption2.weight(.bold))
            .foregroundColor(accent)
        }
      } compactTrailing: {
        Text(context.state.startedAt, style: .timer)
          .font(.caption2.weight(.bold))
          .monospacedDigit()
          .frame(maxWidth: 46)
      } minimal: {
        Image(systemName: modeSymbol(context.state.activeMode, metric: context.state.activeMetric))
          .foregroundColor(accent)
      }
      .widgetURL(URL(string: "pulsefit://live-track/next"))
    }
  }

  private func miniStat(_ label: String, _ value: String, _ color: Color, active: Bool) -> some View {
    VStack(spacing: 1) {
      Text(label)
        .font(.system(size: 9, weight: .semibold))
        .foregroundColor(active ? color : .secondary)
      Text(value)
        .font(.system(size: 11, weight: .bold, design: .rounded))
        .monospacedDigit()
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, 4)
    .background(active ? color.opacity(0.16) : Color.secondary.opacity(0.10))
    .clipShape(RoundedRectangle(cornerRadius: 8))
  }
}

@available(iOS 16.2, *)
@main
struct PulseFitWorkoutWidgetBundle: WidgetBundle {
  var body: some Widget {
    PulseFitWorkoutLiveActivityWidget()
  }
}
#endif
