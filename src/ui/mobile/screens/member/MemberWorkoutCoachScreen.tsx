import { useMemo, useState } from "react";
import { Pressable } from "../../components/NativePressable";
import { Ionicons } from "@expo/vector-icons";
import { CameraView } from "expo-camera";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { Screen } from "../../components/Screen";
import { GenderWorkoutIllustration } from "../../../../components/GenderWorkoutIllustration";
import { WorkoutLivePill } from "../../../../components/WorkoutLivePill";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { lightThemeColors } from "../../theme/theme";
import { createStyles } from "../../styles/screens/member/MemberWorkoutCoachScreen.styles";
import { getApiErrorMessage } from "../../../../services/api/client";
import type * as React from "react";
import type {
  useMemberWorkoutSessionScreenPresentation,
  useSkeletonPresentation,
  useAnglePresentation,
  useOverlayPresentation,
  usePhasesPresentation,
  useMetricPresentation,
  useQueuePresentation,
  useCheckPresentation,
  useTipPresentation,
} from "../../../../screens/member/MemberWorkoutCoachScreen";

export function MemberWorkoutSessionScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberWorkoutSessionScreenPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [queueExpanded, setQueueExpanded] = useState(false);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  switch (model.kind) {
    case "view1": {
      return (
        <Screen contentContainerStyle={s.center}>
          <ActivityIndicator size="large" color="#E91E63" />
          <Text style={s.muted}>Preparing your active workout...</Text>
        </Screen>
      );
    }
    case "view2": {
      const { query, navigation } = model.props as any;
      return (
        <Screen contentContainerStyle={s.center}>
          <Ionicons name="alert-circle-outline" size={42} color="#E91E63" />
          <Text style={s.title}>Workout unavailable</Text>
          <Text style={[s.muted, { textAlign: "center" }]}>
            {query?.error ? getApiErrorMessage(query.error) : "No exercises available in this plan."}
          </Text>
          {navigation?.goBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Workouts"
              onPress={() => navigation.goBack()}
              style={[s.complete, { flex: undefined, paddingHorizontal: 22, marginTop: 6 }]}
            >
              <Ionicons name="arrow-back" size={18} color="#FFFFFF" />
              <Text style={s.buttonText}>Back to Workouts</Text>
            </Pressable>
          ) : null}
        </Screen>
      );
    }
    case "view3": {
      const {
        navigation,
        workout,
        setNumber,
        exercise,
        index,
        exercises,
        time,
        elapsed,
        setPaused,
        paused,
        detector,
        cameraOpen,
        closeCamera,
        facing,
        Skeleton,
        pose,
        reps,
        target,
        analysis,
        quality,
        rom,
        Angle,
        back,
        hip,
        score,
        openCamera,
        setFacing,
        setTracking,
        tracking,
        setAnalysis,
        engine,
        rest,
        nextIndex,
        setRest,
        Phases,
        complete,
        completeSet,
        Metric,
        fatigue,
        doneSets,
        totalSets,
        Queue,
        sets,
        goTo,
        Check,
        Tip,
        liveTrack,
      } = model.props as any;

      const completedSetsForCurrent = sets[index] ?? 0;
      const isFinalSetOfWorkout = setNumber >= exercise.sets && index >= exercises.length - 1;
      const sessionPercent = totalSets > 0 ? Math.min(100, Math.round((doneSets / totalSets) * 100)) : 0;
      const completedExercisesCount = exercises.filter(
        (item: any, i: number) => (sets[i] ?? 0) >= item.sets,
      ).length;
      const showInsights = cameraOpen || insightsOpen;
      const queueLimit = 5;
      const visibleQueue = queueExpanded ? exercises : exercises.slice(0, queueLimit);

      const handleDecrementRep = () => {
        if (reps <= 0) return;
        if (typeof engine?.current?.undoManualRep === "function") {
          setAnalysis(engine.current.undoManualRep());
        } else {
          setAnalysis((prev: any) => ({
            ...prev,
            repetitions: Math.max(0, (prev?.repetitions ?? 0) - 1),
          }));
        }
      };

      const handleIncrementRep = () => {
        if (typeof engine?.current?.confirmManualRep === "function") {
          setAnalysis(engine.current.confirmManualRep());
        } else {
          setAnalysis((prev: any) => ({
            ...prev,
            repetitions: (prev?.repetitions ?? 0) + 1,
          }));
        }
      };

      const handleToggleCamera = () => {
        if (cameraOpen) {
          closeCamera?.();
        } else {
          void openCamera?.();
        }
      };

      return (
        <Screen scroll maxWidth="none" contentContainerStyle={s.screen}>
          {/* 1. Single-Row Compact Top Bar */}
          <View style={s.topbar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back to workout plan"
              onPress={() => navigation.goBack()}
              style={({ pressed }) => [s.topButton, pressed && { opacity: 0.72 }]}
            >
              <Ionicons name="chevron-back" size={19} color={colors.ink} />
              <Text style={s.topButtonText}>Back</Text>
            </Pressable>

            <View style={s.timer} accessible accessibilityLabel={`Elapsed time ${time(elapsed)}`}>
              <View style={[s.timerDot, paused && s.timerDotPaused]} />
              <Ionicons name="stopwatch-outline" size={17} color="#E91E63" />
              <Text style={s.timerText}>{time(elapsed)}</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={paused ? "Resume workout" : "Pause workout"}
              onPress={() => setPaused((v: boolean) => !v)}
              style={({ pressed }) => [
                s.topButton,
                paused && s.topButtonResume,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons
                name={paused ? "play" : "pause"}
                size={16}
                color={paused ? "#FFFFFF" : colors.ink}
              />
              <Text style={[s.topButtonText, paused && s.topButtonTextResume]}>
                {paused ? "Resume" : "Pause"}
              </Text>
            </Pressable>
          </View>

          {/* 1b. Live Track Dynamic Pill (Warm-Up -> Workout -> Workout Goal with live timer) */}
          {liveTrack?.isLiveTracking && liveTrack?.snapshot && typeof WorkoutLivePill === "function" ? (
            <WorkoutLivePill
              visible={liveTrack.isLiveTracking}
              activeMode={liveTrack.activeMode ?? "workout"}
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
              onStop={() => {
                setPaused(true);
                liveTrack.stopLiveTrack?.();
              }}
            />
          ) : null}

          {/* 2. Workout Identity + Overall Progress Strip */}
          <View style={s.sessionHeader}>
            <View style={s.sessionHeaderTop}>
              <Text style={s.eyebrow}>ACTIVE WORKOUT</Text>
              <View style={s.exerciseStepPill}>
                <Text style={s.exerciseStepPillText}>
                  {`Exercise ${index + 1} of ${exercises.length}`}
                </Text>
              </View>
            </View>
            <View style={s.sessionTitleRow}>
              <Text style={s.title} numberOfLines={1}>
                {workout.workout_plan_name}
              </Text>
              <Text style={s.sessionSetsText}>
                {`${doneSets}/${totalSets} sets`}
              </Text>
            </View>
            <View style={s.sessionProgressTrack}>
              <View
                style={[
                  s.sessionProgressFill,
                  {
                    width: `${sessionPercent > 0 ? Math.max(4, sessionPercent) : 0}%`,
                    backgroundColor: sessionPercent >= 100 ? "#34C759" : "#E91E63",
                  },
                ]}
              />
            </View>
          </View>

          {/* 3. Interactive Paused Banner (One-tap Resume, never traps user behind a dead overlay) */}
          {paused ? (
            <View style={s.pausedBanner}>
              <View style={s.pausedBannerLeft}>
                <View style={s.pausedIconWrap}>
                  <Ionicons name="pause" size={18} color="#E91E63" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.pausedTitle}>Workout Paused</Text>
                  <Text style={s.pausedSub} numberOfLines={1}>
                    Timer paused — resume when ready
                  </Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Resume active workout"
                onPress={() => setPaused(false)}
                style={({ pressed }) => [s.resumePillBtn, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="play" size={14} color="#FFFFFF" />
                <Text style={s.resumePillText}>Resume</Text>
              </Pressable>
            </View>
          ) : null}

          {/* 4. Interactive Rest Timer Card */}
          {rest > 0 ? (
            <View style={s.restCard}>
              <View style={s.restHeaderRow}>
                <View style={s.restBadge}>
                  <Ionicons name="hourglass-outline" size={13} color="#007AFF" />
                  <Text style={s.restLabel}>REST TIMER</Text>
                </View>
                <Text style={s.restNextText} numberOfLines={1}>
                  {nextIndex !== null
                    ? `Up next: ${exercises[nextIndex]?.name}`
                    : `Up next: Set ${setNumber} of ${exercise.sets}`}
                </Text>
              </View>
              <View style={s.restBodyRow}>
                <Text style={s.restTime}>{time(rest)}</Text>
                <View style={s.restActionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add 15 seconds rest"
                    onPress={() => setRest((v: number) => Math.min(300, v + 15))}
                    style={({ pressed }) => [s.restAddBtn, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={s.restAddBtnText}>+15s</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Skip rest timer"
                    onPress={() => setRest(0)}
                    style={({ pressed }) => [s.restSkipBtn, pressed && { opacity: 0.85 }]}
                  >
                    <Text style={s.restSkipBtnText}>Skip Rest</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          {/* 5. Hero Current Exercise Card (Fits Cleanly Above the Fold) */}
          <View style={s.exerciseCard}>
            <View style={s.exerciseHeaderRow}>
              <View style={s.exerciseHeaderLeft}>
                <View style={s.exerciseIndexPill}>
                  <Text style={s.exerciseIndexPillText}>
                    {String(index + 1).padStart(2, "0")}
                  </Text>
                </View>
                <View style={s.exerciseHeaderCopy}>
                  <Text style={s.exerciseName} numberOfLines={2}>
                    {exercise.name}
                  </Text>
                  <Text style={s.exerciseMeta} numberOfLines={1}>
                    {`${exercise.group} • ${exercise.equipment} • Rest ${exercise.rest}`}
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={cameraOpen ? "Close AI form camera" : "Open AI form camera"}
                onPress={handleToggleCamera}
                style={({ pressed }) => [
                  s.cameraToggleBtn,
                  cameraOpen && s.cameraToggleBtnActive,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Ionicons
                  name={cameraOpen ? "close" : "camera-outline"}
                  size={15}
                  color={cameraOpen ? "#FFFFFF" : "#E91E63"}
                />
                <Text
                  style={[s.cameraToggleText, cameraOpen && s.cameraToggleTextActive]}
                >
                  {cameraOpen ? "Close" : "AI Cam"}
                </Text>
              </Pressable>
            </View>

            {/* Visual Stage: Clean Guided Demo OR Non-Overlapping AI Form Camera */}
            {cameraOpen ? (
              <>
                <View style={s.stage}>
                  <View nativeID="ai-coach-camera" style={s.camera}>
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing={facing}
                      mirror={facing === "front"}
                    />
                  </View>
                  <View style={s.shade} />
                  <Skeleton landmarks={pose.landmarks} mirrored={facing === "front"} />

                  {/* Clean Top Flex HUD Bar (Zero Overlap) */}
                  <View style={s.cameraTopHud}>
                    <View style={s.hudPill}>
                      <Text style={s.hudPillLabel}>REPS</Text>
                      <Text style={s.hudPillValue}>{`${reps}/${target}`}</Text>
                    </View>
                    <View style={s.hudPill}>
                      <Text style={s.hudPillLabel}>ROM</Text>
                      <Text style={s.hudPillValue}>{`${rom}%`}</Text>
                    </View>
                    <View style={s.live}>
                      <Text style={s.liveText}>{detector}</Text>
                    </View>
                  </View>

                  {/* Clean Bottom Flex Camera Controls */}
                  <View style={s.controlsWrap}>
                    <View style={s.controls}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Switch camera"
                        onPress={() =>
                          setFacing((v: "front" | "back") => (v === "front" ? "back" : "front"))
                        }
                        style={s.round}
                      >
                        <Ionicons name="camera-reverse-outline" size={21} color="#FFFFFF" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          tracking ? "Stop movement tracking" : "Start movement tracking"
                        }
                        onPress={() => setTracking((v: boolean) => !v)}
                        style={s.record}
                      >
                        <Ionicons name={tracking ? "stop" : "play"} size={20} color="#FFFFFF" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Record one manual repetition"
                        onPress={handleIncrementRep}
                        style={s.round}
                      >
                        <Ionicons name="flash" size={20} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  </View>
                </View>

                {/* Live Coach Feedback cleanly BELOW camera frame */}
                <View style={s.cameraFeedbackBar}>
                  <Ionicons
                    name={score >= 70 ? "checkmark-circle" : "bulb-outline"}
                    size={18}
                    color={score >= 70 ? "#34C759" : "#E91E63"}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.cameraFeedbackTitle}>
                      {score >= 70 ? "Great form!" : "Coach Feedback"}
                    </Text>
                    <Text style={s.cameraFeedbackText} numberOfLines={2}>
                      {pose.error ??
                        analysis.feedback[0] ??
                        "Position your full body inside the frame."}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={s.guidedStage}>
                {exercise.image ? (
                  <Image
                    source={exercise.image}
                    style={s.guidedImage}
                    resizeMode="contain"
                  />
                ) : typeof GenderWorkoutIllustration === "function" ? (
                  <View style={[s.guidedImage, { alignItems: "center", justifyContent: "center" }]}>
                    <GenderWorkoutIllustration
                      gender={exercise.gender ?? (model.props as any).memberGender}
                      category={exercise.group}
                      exerciseName={exercise.name}
                      size={132}
                      dark={Boolean(theme?.isDark)}
                    />
                  </View>
                ) : (
                  <Image
                    source={require("../../../../../assets/images/workout-floor.jpg")}
                    style={s.guidedImage}
                    resizeMode="contain"
                  />
                )}
                <View style={s.guidedBottomBar}>
                  <View style={s.guidedTargetBadge}>
                    <Ionicons name="repeat-outline" size={13} color="#34C759" />
                    <Text style={s.guidedTargetText}>
                      {`Target: ${exercise.reps} reps`}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Start Camera Analysis"
                    onPress={() => void openCamera()}
                    style={({ pressed }) => [s.guidedCameraPill, pressed && { opacity: 0.85 }]}
                  >
                    <Ionicons name="camera" size={13} color="#FFFFFF" />
                    <Text style={s.guidedCameraPillText}>Start Camera Analysis</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Set Progress Pills */}
            <View style={s.setsStrip}>
              {Array.from({ length: exercise.sets }, (_, i) => {
                const num = i + 1;
                const isDone = num <= completedSetsForCurrent;
                const isCurrent = !isDone && num === setNumber;
                return (
                  <View
                    key={`set-${num}`}
                    style={[
                      s.setChip,
                      isDone && s.setChipDone,
                      isCurrent && s.setChipCurrent,
                    ]}
                  >
                    {isDone ? (
                      <Ionicons name="checkmark" size={13} color="#34C759" />
                    ) : null}
                    <Text
                      style={[
                        s.setChipText,
                        isDone && s.setChipTextDone,
                        isCurrent && s.setChipTextCurrent,
                      ]}
                    >
                      {`Set ${num}`}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Thumb-Friendly Rep Counter */}
            <View style={s.repRow}>
              <View style={s.repLabelCol}>
                <Text style={s.repKicker}>{`SET ${setNumber} OF ${exercise.sets}`}</Text>
                <Text style={s.repTargetSub}>{`Goal: ${target} reps`}</Text>
              </View>
              <View style={s.repStepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease reps"
                  disabled={reps <= 0}
                  onPress={handleDecrementRep}
                  style={({ pressed }) => [
                    s.repStepBtn,
                    reps <= 0 && s.disabled,
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <Ionicons name="remove" size={20} color={colors.ink} />
                </Pressable>
                <Text style={s.repValueText} accessibilityLabel={`${reps} reps recorded`}>
                  {reps}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add one rep"
                  onPress={handleIncrementRep}
                  style={({ pressed }) => [
                    s.repStepBtn,
                    s.repStepBtnPlus,
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <Ionicons name="add" size={20} color="#E91E63" />
                </Pressable>
              </View>
            </View>

            {/* Primary Action Bar (Prev • Complete Set / Finish Workout • Next) */}
            <View style={s.actionBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous exercise"
                disabled={index <= 0}
                onPress={() => goTo(index - 1)}
                style={({ pressed }) => [
                  s.navExerciseBtn,
                  index <= 0 && s.disabled,
                  pressed && { opacity: 0.72 },
                ]}
              >
                <Ionicons name="chevron-back" size={20} color={colors.ink} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isFinalSetOfWorkout ? "Finish Workout" : "Complete Set"}
                disabled={paused || rest > 0 || complete.isPending}
                onPress={completeSet}
                accessibilityState={{ disabled: paused || rest > 0 || complete.isPending }}
                style={({ pressed }) => [
                  s.complete,
                  isFinalSetOfWorkout && s.completeFinish,
                  (paused || rest > 0) && s.disabled,
                  pressed && { opacity: 0.85 },
                ]}
              >
                {complete.isPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={isFinalSetOfWorkout ? "trophy-outline" : "checkmark-circle"}
                    size={20}
                    color="#FFFFFF"
                  />
                )}
                <Text style={s.buttonText}>
                  {paused
                    ? "Paused"
                    : rest > 0
                      ? `Resting (${time(rest)})`
                      : isFinalSetOfWorkout
                        ? "Finish Workout"
                        : `Complete Set ${setNumber}`}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next exercise"
                disabled={index >= exercises.length - 1}
                onPress={() => goTo(index + 1)}
                style={({ pressed }) => [
                  s.navExerciseBtn,
                  index >= exercises.length - 1 && s.disabled,
                  pressed && { opacity: 0.72 },
                ]}
              >
                <Ionicons name="chevron-forward" size={20} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          {complete.error ? (
            <Text style={s.error}>{getApiErrorMessage(complete.error)}</Text>
          ) : null}

          {/* 6. Full-Width Interactive Workout Queue */}
          <View style={s.sideCard}>
            <View style={s.sideHead}>
              <View style={s.sideTitleRow}>
                <Ionicons name="list-outline" size={18} color="#E91E63" />
                <Text style={s.sideTitle}>Workout Queue</Text>
              </View>
              <Text style={s.queueProgress}>
                {`${completedExercisesCount}/${exercises.length} Done`}
              </Text>
            </View>
            <View style={s.queue}>
              {visibleQueue.map((item: any, i: number) => (
                <Queue
                  key={`${item.name}-${i}`}
                  item={item}
                  index={i}
                  active={i === index}
                  completed={sets[i] ?? 0}
                  onPress={() => goTo(i)}
                />
              ))}
            </View>
            {exercises.length > queueLimit ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  queueExpanded
                    ? "Show fewer exercises"
                    : `View all ${exercises.length} exercises`
                }
                onPress={() => setQueueExpanded((v) => !v)}
                style={({ pressed }) => [s.viewAll, pressed && { opacity: 0.72 }]}
              >
                <Text style={s.viewAllText}>
                  {queueExpanded
                    ? "Show fewer exercises"
                    : `View all ${exercises.length} exercises`}
                </Text>
                <Ionicons
                  name={queueExpanded ? "chevron-up" : "chevron-down"}
                  size={15}
                  color="#007AFF"
                />
              </Pressable>
            ) : null}
          </View>

          {/* 7. Collapsible Form Insights & Coaching Card (Progressive Disclosure) */}
          <View style={s.sideCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle form insights and coaching tips"
              accessibilityState={{ expanded: showInsights }}
              onPress={() => setInsightsOpen((v) => !v)}
              style={({ pressed }) => [s.accordionToggle, pressed && { opacity: 0.75 }]}
            >
              <View style={s.sideTitleRow}>
                <Ionicons name="analytics-outline" size={18} color="#007AFF" />
                <Text style={s.sideTitle}>Form Insights & Coaching</Text>
              </View>
              <Ionicons
                name={showInsights ? "chevron-up" : "chevron-down"}
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>

            {showInsights ? (
              <View style={s.accordionBody}>
                {cameraOpen ? (
                  <View>
                    <Text style={s.subSectionKicker}>JOINT TRACKING</Text>
                    <View style={s.angleRow}>
                      <Angle
                        label="Back Angle"
                        value={back ? `${back}°` : "--"}
                        good={back > 0 && back <= 30}
                      />
                      <Angle
                        label="Hip Angle"
                        value={hip ? `${hip}°` : "--"}
                        good={hip >= 150}
                      />
                      <Angle
                        label="Position"
                        value={
                          analysis.fullBodyVisible
                            ? "Full"
                            : analysis.framesProcessed
                              ? "Partial"
                              : "--"
                        }
                        good={analysis.fullBodyVisible}
                      />
                    </View>
                  </View>
                ) : null}

                <View>
                  <Text style={s.subSectionKicker}>MOVEMENT PHASES</Text>
                  <Phases phase={analysis.phase} />
                </View>

                <View>
                  <Text style={s.subSectionKicker}>SESSION METRICS</Text>
                  <View style={s.metrics}>
                    <Metric
                      label="Form Score"
                      value={analysis.framesProcessed ? `${score}%` : "--"}
                      sub={quality}
                      ring
                    />
                    <Metric
                      label="Tempo"
                      value={analysis.tempoSeconds ? `${analysis.tempoSeconds}s` : "--"}
                      sub={analysis.tempoSeconds ? "Controlled" : "Waiting"}
                    />
                    <Metric
                      label="Stability"
                      value={analysis.framesProcessed ? `${Math.round(analysis.stability)}%` : "--"}
                      sub={analysis.stability >= 85 ? "Excellent" : "Keep Steady"}
                    />
                    <Metric
                      label="Fatigue"
                      value={fatigue}
                      sub={`${doneSets}/${totalSets} sets`}
                      warning={fatigue !== "Low"}
                    />
                  </View>
                </View>

                <View style={s.tipsGroup}>
                  <Text style={s.subSectionKicker}>FORM CHECKLIST</Text>
                  <Check text={`Keep the ${exercise.group.toLowerCase()} engaged throughout.`} />
                  <Check text="Control the lowering (eccentric) phase smoothly." />
                  <Check text="Breathe out during exertion; stop if you feel sharp pain." warning />
                </View>

                <View style={s.tipsGroup}>
                  <Text style={s.subSectionKicker}>QUICK TIPS</Text>
                  <Tip text="Focus on mind-muscle connection and full range of motion." />
                  <Tip text="Quality reps beat rushing through sets." />
                </View>
              </View>
            ) : null}
          </View>
        </Screen>
      );
    }
  }
}

export function SkeletonView({
  model,
}: {
  model: ReturnType<typeof useSkeletonPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, CONNECTIONS, landmarks, x, y } = model.props;
      return (
        <View style={s.skeleton}>
          <Svg width="100%" height="100%" viewBox="0 0 640 410">
            {CONNECTIONS.map(([a, b]) =>
              landmarks[a] &&
              landmarks[b] &&
              landmarks[a].confidence > 0.42 &&
              landmarks[b].confidence > 0.42 ? (
                <Line
                  key={`${a}-${b}`}
                  x1={x(landmarks[a])}
                  y1={y(landmarks[a])}
                  x2={x(landmarks[b])}
                  y2={y(landmarks[b])}
                  stroke="#34C759"
                  strokeWidth="4"
                />
              ) : null,
            )}
            {landmarks.map((p, i) =>
              p.confidence > 0.42 ? (
                <Circle
                  key={p.name}
                  cx={x(p)}
                  cy={y(p)}
                  r={i < 11 ? 3 : 6}
                  fill="#34C759"
                  stroke="#34C759"
                  strokeWidth="3"
                />
              ) : null,
            )}
          </Svg>
        </View>
      );
    }
  }
}

export function AngleView({
  model,
}: {
  model: ReturnType<typeof useAnglePresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { label, value, good } = model.props;
      return (
        <View style={s.angle}>
          <Text style={s.angleLabel} numberOfLines={1}>
            {label}
          </Text>
          <View style={s.angleLine}>
            <Text style={s.angleValue}>{value}</Text>
            <Ionicons
              name={good ? "checkmark-circle" : "alert-circle"}
              size={15}
              color={good ? "#34C759" : "#E91E63"}
            />
          </View>
          <Text style={[s.angleStatus, !good && s.warning]}>{good ? "Good" : "Adjust"}</Text>
        </View>
      );
    }
  }
}

export function OverlayView({
  model,
}: {
  model: ReturnType<typeof useOverlayPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, icon, title } = model.props;
      return (
        <View style={s.overlay}>
          <Ionicons name={icon} size={56} color="#E91E63" />
          <Text style={s.overlayTitle}>{title}</Text>
        </View>
      );
    }
  }
}

export function PhasesView({
  model,
}: {
  model: ReturnType<typeof usePhasesPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { items, phase } = model.props;
      return (
        <View style={s.phases}>
          {items.map((label, i) => {
            const active =
              phase === "waiting" ? i === 0 : phase === "lowered" ? i <= 1 : i >= 2;
            return (
              <View key={label} style={s.phase}>
                <View style={[s.phaseNumber, active && s.phaseActive]}>
                  <Text style={[s.phaseNumberText, active && s.phaseNumberTextActive]}>
                    {i + 1}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.phaseLabel} numberOfLines={1}>
                    {label}
                  </Text>
                  <Text style={[s.phaseStatus, active && s.good]}>
                    {active ? (i === 2 ? "Great" : "Active") : "Waiting"}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      );
    }
  }
}

export function MetricView({
  model,
}: {
  model: ReturnType<typeof useMetricPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { label, ring, warning, value, sub } = model.props;
      return (
        <View style={s.metric}>
          <Text style={s.metricLabel}>{label}</Text>
          <View style={ring ? s.ring : undefined}>
            <Text style={[s.metricValue, warning && s.warningValue]}>{value}</Text>
          </View>
          <Text style={[s.metricSub, warning && s.warning]}>{sub}</Text>
        </View>
      );
    }
  }
}

export function QueueView({
  model,
}: {
  model: ReturnType<typeof useQueuePresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { onPress, active, index, item, completed } = model.props;
      const isDone = completed >= item.sets;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Select exercise ${index + 1}: ${item.name}`}
          accessibilityState={{ selected: active }}
          onPress={onPress}
          style={({ pressed }) => [
            s.queueItem,
            active && s.queueActive,
            pressed && { opacity: 0.74 },
          ]}
        >
          <View
            style={[
              s.queueNumber,
              active && s.queueNumberActive,
              !active && isDone && s.queueNumberDone,
            ]}
          >
            {isDone && !active ? (
              <Ionicons name="checkmark" size={14} color="#34C759" />
            ) : (
              <Text style={[s.queueNumberText, active && s.queueNumberTextActive]}>
                {index + 1}
              </Text>
            )}
          </View>
          {item.image ? (
            <Image source={item.image} style={s.queueImage} resizeMode="contain" />
          ) : null}
          <View style={s.queueCopy}>
            <Text numberOfLines={1} style={s.queueName}>
              {item.name}
            </Text>
            <Text style={s.queueMeta}>
              {`${completed}/${item.sets} sets • ${item.reps} reps`}
            </Text>
          </View>
          {active ? (
            <View style={s.play}>
              <Ionicons name="play" size={13} color="#FFFFFF" />
            </View>
          ) : (
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          )}
        </Pressable>
      );
    }
  }
}

export function CheckView({
  model,
}: {
  model: ReturnType<typeof useCheckPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { warning, text } = model.props;
      return (
        <View style={s.listRow}>
          <Ionicons
            name={warning ? "alert-circle" : "checkmark-circle"}
            size={17}
            color={warning ? "#E91E63" : "#34C759"}
          />
          <Text style={[s.listText, warning && s.warning]}>{text}</Text>
        </View>
      );
    }
  }
}

export function TipView({
  model,
}: {
  model: ReturnType<typeof useTipPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  const s = useMemo(() => createStyles(colors), [colors]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { text } = model.props;
      return (
        <View style={s.listRow}>
          <Ionicons name="checkmark-circle-outline" size={16} color="#E91E63" />
          <Text style={s.listText}>{text}</Text>
        </View>
      );
    }
  }
}
