import { Pressable } from "../../components/NativePressable";
import { showAlert } from "../../../../utils/appAlert";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Image, RefreshControl, ScrollView, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { Screen } from "../../components/Screen";
import { GenderWorkoutIllustration } from "../../../../components/GenderWorkoutIllustration";
import { WorkoutLivePill } from "../../../../components/WorkoutLivePill";
import { WorkoutWarmupCard } from "../../../../components/WorkoutWarmupCard";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { resolveWarmupForWorkout } from "../../../../utils/workoutWarmup";
import { lightThemeColors } from "../../theme/theme";
import { getApiErrorMessage } from "../../../../services/api/client";
import type * as React from "react";
import type {
  useMemberWorkoutDetailScreenPresentation,
  useActionPresentation,
  useInfoPresentation,
  usePanelPresentation,
  useSummaryPresentation,
  useExercisePanelPresentation,
  useTipsPresentation,
  useTipPresentation,
  useProgressChartPresentation,
} from "../../../../screens/member/MemberWorkoutDetailScreen";

type Tab = "plan" | "details" | "notes" | "history";
type Icon = keyof typeof Ionicons.glyphMap;

export function MemberWorkoutDetailScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberWorkoutDetailScreenPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s } = model.props;
      return (
        <Screen contentContainerStyle={s.center}>
          <ActivityIndicator size="large" color="#E91E63" />
          <Text style={s.muted}>Loading workout plan...</Text>
        </Screen>
      );
    }
    case "view2": {
      const { s, query, Action, navigation } = model.props;
      return (
        <Screen contentContainerStyle={s.center}>
          <Ionicons name="alert-circle-outline" size={38} color="#FF3B30" />
          <Text style={s.pageTitle}>
            {query.error ? "Couldn't load this plan" : "Workout plan not found"}
          </Text>
          <Text style={s.muted}>
            {query.error
              ? getApiErrorMessage(query.error)
              : "Return to workouts and select another plan."}
          </Text>
          <Action icon="arrow-back" label="Back to Workouts" onPress={() => navigation.goBack()} />
        </Screen>
      );
    }
    case "view3": {
      const {
        s,
        query,
        navigation,
        workout,
        Action,
        planStatus,
        stacked,
        heroImage,
        exercises,
        Info,
        duration,
        focus,
        equipment,
        setTab,
        tab,
        ExercisePanel,
        Panel,
        muscleImages,
        muscleKey,
        Summary,
        totalSets,
        totalRepsLow,
        Tips,
        ProgressChart,
        liveTrack,
        onWarmupLiveChange,
        warmupStopSignal,
      } = model.props;
      const isCompleted = planStatus(workout) === "Completed";
      const startSession = () =>
        navigation.navigate("MemberWorkoutSession", {
          workoutPlanUuid: workout.workout_plan_uuid,
          exerciseIndex: 0,
        });

      return (
        <Screen
          scroll
          maxWidth="none"
          contentContainerStyle={s.screen}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => {
                void query.refetch();
              }}
              tintColor="#E91E63"
            />
          }
        >
          {/* Live Track Dynamic Pill (appears automatically when Warm-Up or Workout starts) */}
          {liveTrack?.isLiveTracking && liveTrack?.snapshot && typeof WorkoutLivePill === "function" ? (
            <WorkoutLivePill
              visible={liveTrack.isLiveTracking}
              activeMode={liveTrack.activeMode ?? "warmup"}
              pillText={liveTrack.snapshot.pillText}
              pillIcon={liveTrack.snapshot.pillIcon}
              accentColor={liveTrack.snapshot.pillAccentColor}
              trackColor={liveTrack.snapshot.pillTrackColor}
              lockScreenCaption={
                liveTrack.transport === "native_live_activity" ||
                liveTrack.transport === "local_notification"
                  ? liveTrack.lockScreenStatusText
                  : null
              }
              lockScreenIsLive={liveTrack.transport !== "in_app_only"}
              dark={Boolean(theme?.isDark)}
              onCycleMode={() => liveTrack.cycleLiveMode?.()}
              onStop={() => liveTrack.stopLiveTrack?.()}
            />
          ) : null}

          {/* Mobile-Friendly Navigation & Primary CTA Header */}
          <View style={s.topbar}>
            <View style={s.topbarNavRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => navigation.goBack()}
                style={({ pressed }) => [s.back, pressed && { opacity: 0.72 }]}
              >
                <Ionicons name="chevron-back" size={20} color={colors.ink} />
                <Text style={[s.backText, { color: colors.ink }]}>Back</Text>
              </Pressable>
              <Action
                icon={isCompleted ? "repeat-outline" : "play"}
                label={isCompleted ? "Repeat Workout" : "Start Workout"}
                onPress={startSession}
              />
            </View>

            <View style={s.planHeading}>
              <View style={s.planIcon}>
                <Ionicons name="barbell" size={22} color="#E91E63" />
              </View>
              <View style={s.planHeadingCopy}>
                <Text style={s.pageTitle} numberOfLines={2}>
                  {workout.workout_plan_name}
                </Text>
                <Text style={s.subtitle} numberOfLines={1}>
                  {`${workout.goal} • ${workout.gym_name ?? "PulseFit"}`}
                </Text>
              </View>
            </View>
          </View>

          {/* Overview Hero Card */}
          <View style={[s.overview, stacked && s.column]}>
            <View style={[s.heroWrap, stacked && s.heroWrapStacked]}>
              <Image source={heroImage} style={s.hero} resizeMode="cover" />
              <View
                style={[
                  s.heroStatus,
                  isCompleted && { backgroundColor: "rgba(52, 199, 89, 0.92)" },
                ]}
              >
                <Text style={s.heroStatusText}>{planStatus(workout)}</Text>
              </View>
            </View>
            <View style={s.overviewInfo}>
              <Text style={s.overviewTitle}>{workout.workout_plan_name}</Text>
              <View style={s.trainerLine}>
                <Ionicons
                  name={workout.is_default_plan ? "repeat-outline" : "person-outline"}
                  size={14}
                  color={workout.is_default_plan ? "#007AFF" : colors.textSecondary}
                />
                <Text style={s.muted} numberOfLines={2}>
                  {workout.is_default_plan
                    ? `PulseFit Default Plan • ${workout.repeat_summary ?? `${workout.weekly_frequency ?? 1}x/week`}`
                    : `Trainer: ${workout.trainer_name ?? "Not assigned"} • ${exercises[0]?.name ?? workout.goal}`}
                </Text>
              </View>
              <View style={s.infoTiles}>
                <Info icon="stats-chart" label="Level" value={workout.level} tone="#E91E63" />
                <Info
                  icon="time-outline"
                  label="Duration"
                  value={`${duration}-${duration + 15} min`}
                  tone="#007AFF"
                />
                <Info icon="locate-outline" label="Focus" value={focus} tone="#FF3B30" />
                <Info icon="barbell-outline" label="Equipment" value={equipment} tone="#34C759" />
              </View>
              <Text style={s.description}>
                {`This workout is designed to build strength and improve your ${focus.toLowerCase()} with controlled compound and isolation movements.`}
              </Text>
            </View>
          </View>

          {/* Horizontal Scrollable Pill Tabs (Never wraps awkwardly on narrow phones) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.tabsScroll}
          >
            {(
              [
                ["plan", "barbell-outline", "Workout Plan"],
                ["details", "body-outline", "Exercise Details"],
                ["notes", "document-text-outline", "Notes"],
                ["history", "time-outline", "History"],
              ] as Array<[Tab, Icon, string]>
            ).map(([key, icon, label]) => {
              const selected = tab === key;
              return (
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  key={key}
                  onPress={() => setTab(key)}
                  style={[s.tab, selected && s.tabActive]}
                >
                  <Ionicons
                    name={icon}
                    size={16}
                    color={selected ? "#FFFFFF" : colors.textSecondary}
                  />
                  <Text style={[s.tabText, selected && s.tabTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Main + Side Content Columns */}
          <View style={[s.content, stacked && s.column]}>
            <View style={[s.mainColumn, stacked && s.fullWidth]}>
              {tab === "plan" || tab === "details" ? (
                <>
                  {typeof WorkoutWarmupCard === "function" &&
                  typeof resolveWarmupForWorkout === "function" ? (
                    <WorkoutWarmupCard
                      warmup={resolveWarmupForWorkout(
                        workout,
                        (model.props as any).memberGender ?? null,
                      )}
                      memberGender={(model.props as any).memberGender ?? null}
                      dark={Boolean(theme?.isDark)}
                      defaultExpanded
                      workoutName={workout.workout_plan_name}
                      externalStopSignal={typeof warmupStopSignal === "number" ? warmupStopSignal : 0}
                      onLiveStateChange={onWarmupLiveChange}
                      workoutCompleted={
                        Boolean(workout.completed_today) ||
                        (workout.completion_status ?? "").toLowerCase().includes("complete")
                      }
                      onStartMainWorkout={() =>
                        navigation.navigate("MemberWorkoutSession", {
                          workoutPlanUuid: workout.workout_plan_uuid,
                        })
                      }
                    />
                  ) : null}
                  <ExercisePanel
                    exercises={exercises}
                    detailed={tab === "details"}
                    onOpen={(exerciseIndex) =>
                      navigation.navigate("MemberExerciseDetail", {
                        workoutPlanUuid: workout.workout_plan_uuid,
                        exerciseIndex,
                      })
                    }
                  />
                </>
              ) : tab === "notes" ? (
                <Panel title="Trainer Notes">
                  <Text style={s.body}>
                    {workout.trainer_notes ??
                      "Your trainer has not added notes for this workout yet."}
                  </Text>
                </Panel>
              ) : (
                <Panel title="Workout History">
                  <Text style={s.body}>Completed workouts: {workout.completed_workouts}</Text>
                  <Text style={s.body}>Missed workouts: {workout.missed_workouts}</Text>
                  <Text style={s.body}>
                    Weekly consistency: {Math.round(workout.weekly_consistency)}%
                  </Text>
                  {workout.is_default_plan && workout.repeat_summary ? (
                    <Text style={s.body}>{workout.repeat_summary}</Text>
                  ) : null}
                  {workout.is_default_plan && (workout.cycle_total_sessions ?? 0) > 0 ? (
                    <Text style={s.body}>
                      {`Weekly cycle progress: ${workout.completed_this_week ?? 0}/${workout.weekly_frequency ?? 1} this workout • ${workout.cycle_completed_sessions ?? 0}/${workout.cycle_total_sessions ?? 0} total this week`}
                    </Text>
                  ) : null}
                </Panel>
              )}
            </View>

            <View style={[s.sideColumn, stacked && s.sideColumnStacked]}>
              <View style={[s.sideTop, stacked && s.column]}>
                <Panel title="Muscle Focus" style={[s.musclePanel, stacked && s.fullWidth]}>
                  <Image source={muscleImages[muscleKey]} style={s.muscle} resizeMode="contain" />
                  <Text style={s.focusLabel}>{focus}</Text>
                </Panel>
                <Panel title="Workout Summary" style={[s.summaryPanel, stacked && s.fullWidth]}>
                  <Summary
                    icon="body-outline"
                    label="Total Exercises"
                    value={`${exercises.length}`}
                    tone="#007AFF"
                  />
                  <Summary
                    icon="grid-outline"
                    label="Total Sets"
                    value={`${totalSets}`}
                    tone="#E91E63"
                  />
                  <Summary
                    icon="pulse-outline"
                    label="Total Reps"
                    value={`${totalRepsLow}-${totalRepsLow + totalSets}`}
                    tone="#34C759"
                  />
                  <Summary
                    icon="time-outline"
                    label="Est. Duration"
                    value={`${duration}-${duration + 15} min`}
                    tone="#007AFF"
                  />
                  <Summary
                    icon="flame-outline"
                    label="Calories Burn"
                    value={`${duration * 6}-${duration * 8} kcal`}
                    tone="#FF3B30"
                  />
                </Panel>
              </View>
              <Tips />
              <Panel title="Progress Overview">
                <ProgressChart consistency={Math.round(workout.weekly_consistency)} />
              </Panel>
            </View>
          </View>
        </Screen>
      );
    }
  }
}

export function ActionView({
  model,
}: {
  model: ReturnType<typeof useActionPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { onPress, s, icon, label } = model.props;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={({ pressed }) => [s.action, pressed && { opacity: 0.84 }]}
        >
          <Ionicons name={icon} size={17} color="#FFFFFF" />
          <Text style={s.buttonText}>{label}</Text>
        </Pressable>
      );
    }
  }
}

export function InfoView({
  model,
}: {
  model: ReturnType<typeof useInfoPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, tone, icon, label, detail } = model.props;
      return (
        <View style={s.info}>
          <View style={[s.infoIcon, { backgroundColor: `${tone}18` }]}>
            <Ionicons name={icon} size={17} color={tone} />
          </View>
          <View style={s.infoCopy}>
            <Text style={s.caption}>{label}</Text>
            <Text numberOfLines={1} style={s.infoValue}>
              {detail}
            </Text>
          </View>
        </View>
      );
    }
  }
}

export function PanelView({
  model,
}: {
  model: ReturnType<typeof usePanelPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, style, title, children } = model.props;
      return (
        <View style={[s.panel, style]}>
          <Text style={s.panelTitle}>{title}</Text>
          {children}
        </View>
      );
    }
  }
}

export function SummaryView({
  model,
}: {
  model: ReturnType<typeof useSummaryPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, tone, icon, label, detail } = model.props;
      return (
        <View style={s.summaryRow}>
          <View style={[s.summaryIcon, { borderColor: tone, backgroundColor: `${tone}14` }]}>
            <Ionicons name={icon} size={15} color={tone} />
          </View>
          <Text style={s.summaryLabel}>{label}</Text>
          <Text style={s.summaryValue}>{detail}</Text>
        </View>
      );
    }
  }
}

export function ExercisePanelView({
  model,
}: {
  model: ReturnType<typeof useExercisePanelPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { Panel, detailed, s, exercises, onOpen, fallbackHero } = model.props;
      return (
        <Panel title={detailed ? "Exercise Details" : "Workout Plan"}>
          <View style={s.exerciseCount}>
            <Text style={s.caption}>{exercises.length} Exercises</Text>
          </View>
          <View style={s.exerciseList}>
            {exercises.map((item, index) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.name}`}
                onPress={() => onOpen(index)}
                key={`${item.name}-${index}`}
                style={({ pressed }) => [s.exercise, pressed && { opacity: 0.74 }]}
              >
                <View style={s.number}>
                  <Text style={s.numberText}>{index + 1}</Text>
                </View>
                {item.image ? (
                  <Image
                    source={item.image}
                    style={s.exerciseImage}
                    resizeMode="cover"
                  />
                ) : typeof GenderWorkoutIllustration === "function" ? (
                  <GenderWorkoutIllustration
                    gender={item.gender}
                    category={item.group}
                    exerciseName={item.name}
                    size={52}
                    dark={Boolean(theme?.isDark)}
                  />
                ) : (
                  <Image
                    source={fallbackHero}
                    style={s.exerciseImage}
                    resizeMode="cover"
                  />
                )}
                <View style={s.exerciseCopy}>
                  <Text style={s.exerciseName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={s.exerciseMeta} numberOfLines={2}>
                    {`${item.sets} Sets • ${item.reps} Reps${
                      detailed ? ` • ${item.group} • ${item.equipment}` : ""
                    }`}
                  </Text>
                </View>
                <View style={s.restCol}>
                  <Text style={s.caption}>Rest</Text>
                  <Text style={s.rest}>{item.rest}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              showAlert("Add exercise", "Ask your trainer to add an exercise to this assigned plan.")
            }
            style={({ pressed }) => [s.addExercise, pressed && { opacity: 0.76 }]}
          >
            <Ionicons name="add" size={20} color="#E91E63" />
            <Text style={s.addText}>Request Exercise Addition</Text>
          </Pressable>
        </Panel>
      );
    }
  }
}

export function TipsView({
  model,
}: {
  model: ReturnType<typeof useTipsPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { Panel, s, Tip } = model.props;
      return (
        <Panel title="Training Tips">
          <View style={s.tipGrid}>
            <Tip
              icon="stats-chart"
              text="Control the movement and focus on full range of motion."
              tone="#E91E63"
            />
            <Tip
              icon="shield-checkmark"
              text="Keep your form stable during every repetition."
              tone="#34C759"
            />
            <Tip
              icon="locate"
              text="Squeeze the target muscle at the peak of each rep."
              tone="#007AFF"
            />
            <Tip
              icon="water"
              text="Stay hydrated and take proper rest between sets."
              tone="#FF3B30"
            />
          </View>
        </Panel>
      );
    }
  }
}

export function TipView({
  model,
}: {
  model: ReturnType<typeof useTipPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, tone, icon, text } = model.props;
      return (
        <View style={s.tip}>
          <View style={[s.tipIcon, { backgroundColor: `${tone}18` }]}>
            <Ionicons name={icon} size={17} color={tone} />
          </View>
          <Text style={s.tipText}>{text}</Text>
        </View>
      );
    }
  }
}

export function ProgressChartView({
  model,
}: {
  model: ReturnType<typeof useProgressChartPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, points, consistency } = model.props;
      return (
        <View style={s.chart}>
          <Svg width="100%" height="160" viewBox="0 0 500 160">
            <Line x1="28" y1="130" x2="470" y2="130" stroke="rgba(0, 122, 255, 0.18)" />
            <Line x1="28" y1="80" x2="470" y2="80" stroke="rgba(0, 122, 255, 0.18)" />
            <Line x1="28" y1="30" x2="470" y2="30" stroke="rgba(0, 122, 255, 0.18)" />
            <Polyline points={points} fill="none" stroke="#E91E63" strokeWidth="3" />
            {points.split(" ").map((point, index) => {
              const [cx, cy] = point.split(",");
              return <Circle key={index} cx={cx} cy={cy} r="4" fill="#E91E63" />;
            })}
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, index) => (
              <SvgText
                key={day}
                x={42 + index * 66}
                y="153"
                fill={colors.textSecondary}
                fontSize="11"
              >
                {day}
              </SvgText>
            ))}
          </Svg>
          <View style={s.chartBadge}>
            <Text style={s.chartBadgeText}>{consistency}%</Text>
          </View>
        </View>
      );
    }
  }
}
