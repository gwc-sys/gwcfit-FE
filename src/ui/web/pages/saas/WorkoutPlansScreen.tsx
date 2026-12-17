import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { Screen } from "../../components/Screen";
import { ResourceCrudPanel } from "../../../../features/operations/ResourceCrudPanel";
import { workoutPlanConfig } from "../../../../features/operations/resourceConfigs";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import {
  ActivitySvg,
  DumbbellSvg,
  FlameSvg,
} from "../../../../components/icons/PulseSvgIcons";
import { WorkoutLibraryCardSvg } from "../../../../components/WorkoutLibraryCardSvg";
import { createStyles } from "../../styles/pages/saas/WorkoutPlansScreen.styles";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { getApiErrorMessage } from "../../../../services/api/client";
import type * as React from "react";
import type {
  useStatPresentation,
  useWorkoutPlansScreenPresentation,
} from "../../../../screens/saas/WorkoutPlansScreen";
import type { DefaultWorkoutTemplate, WeekdayName } from "../../../../types/saas";

type OwnerWorkoutTab = "planner" | "library" | "assigned";
type AssignScopeMode = "recurring" | "week" | "dates";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const ALL_WEEKDAYS: WeekdayName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export function WorkoutPlansScreenView({
  model,
}: {
  model: ReturnType<typeof useWorkoutPlansScreenPresentation>;
}): React.ReactNode {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [activeTab, setActiveTab] = useState<OwnerWorkoutTab>("planner");
  const [selectedWorkoutKey, setSelectedWorkoutKey] = useState<string>("back");
  const [assignScope, setAssignScope] = useState<AssignScopeMode>("recurring");
  const [selectedDays, setSelectedDays] = useState<WeekdayName[]>(["Tuesday"]);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [customDateInput, setCustomDateInput] = useState<string>("");
  const [rangeStartInput, setRangeStartInput] = useState<string>("");
  const [rangeEndInput, setRangeEndInput] = useState<string>("");
  const [selectedTrainerId, setSelectedTrainerId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [librarySearch, setLibrarySearch] = useState<string>("");
  const [expandedWorkoutKeys, setExpandedWorkoutKeys] = useState<Record<string, boolean>>({});
  const [assignBanner, setAssignBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return <AccessDeniedScreen />;
    }
    case "view2": {
      const {
        setCreateRequest,
        createRequest,
        plansQuery,
        defaultCatalogQuery,
        memberScheduleQuery,
        membersQuery,
        trainersQuery,
        selectedMemberId,
        setSelectedMemberId,
        scheduleWeekOffset = 0,
        setScheduleWeekOffset,
        isTrainer,
        assignDayWiseMutation,
        assignWeeklyProgramMutation,
        deletePlanMutation,
      } = model.props;

      const plans = plansQuery?.data ?? [];
      const totalPlans = plans.length;
      const totalActivePlans = plans.filter((p) => p.is_active).length;
      const assignedMembers = new Set(plans.map((p) => p.member_id).filter(Boolean)).size;

      const catalogWorkouts: DefaultWorkoutTemplate[] = defaultCatalogQuery?.data?.workouts ?? [];
      const catalogPrograms = defaultCatalogQuery?.data?.programs ?? [];
      const members = membersQuery?.data ?? [];
      const trainers = trainersQuery?.data ?? [];
      const memberSchedule = memberScheduleQuery?.data ?? null;

      const categories = ["All", ...Array.from(new Set(catalogWorkouts.map((w) => w.category)))];
      const filteredCatalog = catalogWorkouts.filter((w) => {
        if (categoryFilter !== "All" && w.category !== categoryFilter) return false;
        if (librarySearch.trim()) {
          const q = librarySearch.trim().toLowerCase();
          return (
            w.title.toLowerCase().includes(q) ||
            w.category.toLowerCase().includes(q) ||
            w.goal.toLowerCase().includes(q) ||
            w.exercises.some((ex) => ex.name.toLowerCase().includes(q))
          );
        }
        return true;
      });

      const selectedMember = members.find((m) => m.id === selectedMemberId) ?? null;
      const selectedWorkoutTemplate =
        catalogWorkouts.find((w) => w.key === selectedWorkoutKey) ?? catalogWorkouts[0] ?? null;
      const maxWeekOffset = memberSchedule?.max_week_offset ?? 0;
      const upcomingValidDays = Array.isArray(memberSchedule?.upcoming_days)
        ? memberSchedule.upcoming_days
        : [];
      const effectiveWeekStart =
        (rangeStartInput.trim() && ISO_DATE_RE.test(rangeStartInput.trim())
          ? rangeStartInput.trim()
          : memberSchedule?.week_start) ?? null;
      const effectiveWeekEnd =
        (rangeEndInput.trim() && ISO_DATE_RE.test(rangeEndInput.trim())
          ? rangeEndInput.trim()
          : memberSchedule?.week_end) ?? null;

      const toggleDay = (day: WeekdayName) => {
        setSelectedDays((prev) =>
          prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
        );
      };

      const toggleSpecificDate = (isoDate: string) => {
        if (!ISO_DATE_RE.test(isoDate)) return;
        setSelectedDates((prev) =>
          prev.includes(isoDate)
            ? prev.filter((d) => d !== isoDate)
            : [...prev, isoDate].sort(),
        );
      };

      const handleAddCustomDate = () => {
        const cleaned = customDateInput.trim();
        if (!ISO_DATE_RE.test(cleaned)) {
          setAssignBanner({ tone: "error", text: "Enter a valid date in YYYY-MM-DD format." });
          return;
        }
        setAssignBanner(null);
        setSelectedDates((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned].sort()));
        setCustomDateInput("");
      };

      const handlePickWorkoutForAssign = (workout: DefaultWorkoutTemplate) => {
        setSelectedWorkoutKey(workout.key);
        const validDefaults = (workout.default_days ?? []).filter((d): d is WeekdayName =>
          ALL_WEEKDAYS.includes(d as WeekdayName),
        );
        if (validDefaults.length > 0) {
          setSelectedDays(validDefaults);
        }
        setAssignBanner(null);
        setActiveTab("planner");
      };

      const canSubmitAssign = Boolean(
        selectedMemberId &&
          selectedWorkoutTemplate &&
          !assignDayWiseMutation?.isPending &&
          (assignScope === "dates"
            ? selectedDates.length > 0
            : selectedDays.length > 0),
      );

      const handleAssignDayWise = () => {
        if (!canSubmitAssign || !selectedMemberId || !selectedWorkoutTemplate) return;
        setAssignBanner(null);

        if (assignScope === "dates") {
          assignDayWiseMutation?.mutate(
            {
              member_id: selectedMemberId,
              trainer_id: isTrainer ? undefined : selectedTrainerId,
              workout_key: selectedWorkoutTemplate.key,
              specific_dates: selectedDates,
            },
            {
              onSuccess: (created) => {
                setAssignBanner({
                  tone: "success",
                  text: `Assigned "${created.title}" to ${selectedMember?.first_name ?? "member"} for date(s): ${selectedDates.join(", ")}. All other valid subscription days keep default workouts.`,
                });
              },
              onError: (err) => {
                setAssignBanner({ tone: "error", text: getApiErrorMessage(err) });
              },
            },
          );
          return;
        }

        const useWeekBounds = assignScope === "week";
        assignDayWiseMutation?.mutate(
          {
            member_id: selectedMemberId,
            trainer_id: isTrainer ? undefined : selectedTrainerId,
            workout_key: selectedWorkoutTemplate.key,
            days: selectedDays,
            ...(useWeekBounds && effectiveWeekStart ? { starts_at: effectiveWeekStart } : {}),
            ...(useWeekBounds && effectiveWeekEnd ? { ends_at: effectiveWeekEnd } : {}),
          },
          {
            onSuccess: (created) => {
              const scopeSuffix =
                useWeekBounds && effectiveWeekStart && effectiveWeekEnd
                  ? ` during ${effectiveWeekStart} to ${effectiveWeekEnd}`
                  : " every week";
              setAssignBanner({
                tone: "success",
                text: `Assigned "${created.title}" to ${selectedMember?.first_name ?? "member"} on ${selectedDays.join(", ")}${scopeSuffix}. Other valid days keep default workouts automatically.`,
              });
            },
            onError: (err) => {
              setAssignBanner({ tone: "error", text: getApiErrorMessage(err) });
            },
          },
        );
      };

      const handleAssignFullProgram = (
        programKey: "body_part_1x" | "ppl_2x" | "upper_lower_2x" | "full_body_3x",
        programName: string,
      ) => {
        if (!selectedMemberId) return;
        setAssignBanner(null);
        const useWeekBounds = assignScope === "week";
        assignWeeklyProgramMutation?.mutate(
          {
            member_id: selectedMemberId,
            trainer_id: isTrainer ? undefined : selectedTrainerId,
            program_key: programKey,
            ...(useWeekBounds && effectiveWeekStart ? { starts_at: effectiveWeekStart } : {}),
            ...(useWeekBounds && effectiveWeekEnd ? { ends_at: effectiveWeekEnd } : {}),
          },
          {
            onSuccess: (createdList) => {
              const rangeNote =
                useWeekBounds && effectiveWeekStart && effectiveWeekEnd
                  ? ` for ${effectiveWeekStart} – ${effectiveWeekEnd}`
                  : "";
              setAssignBanner({
                tone: "success",
                text: `Assigned ${programName} (${createdList.length} day-wise workouts${rangeNote}) to ${selectedMember?.first_name ?? "member"}.`,
              });
            },
            onError: (err) => {
              setAssignBanner({ tone: "error", text: getApiErrorMessage(err) });
            },
          },
        );
      };

      const handleRevertAssignedDay = (planId: string, dayLabel: string) => {
        setAssignBanner(null);
        deletePlanMutation?.mutate(planId, {
          onSuccess: () => {
            setAssignBanner({
              tone: "success",
              text: `Removed assigned workout for ${dayLabel}. Default workout will now show for unassigned days.`,
            });
          },
          onError: (err) => {
            setAssignBanner({ tone: "error", text: getApiErrorMessage(err) });
          },
        });
      };

      const renderCatalogSection = () => (
        <View style={styles.panelCard}>
          <View style={styles.panelHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>WORKOUT LIBRARY</Text>
              <Text style={styles.panelTitle}>
                {`All Default Workouts (${catalogWorkouts.length})`}
              </Text>
              <Text style={styles.panelSubtitle}>
                Every workout type with exercises, sets, reps, and rest. Click &ldquo;Assign Days&rdquo; on any workout to schedule it day-wise for a member.
              </Text>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: colors.background,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 10,
                paddingHorizontal: 10,
                height: 38,
                minWidth: 220,
                gap: 6,
              }}
            >
              <Ionicons name="search-outline" size={15} color={colors.textSecondary} />
              <TextInput
                value={librarySearch}
                onChangeText={setLibrarySearch}
                placeholder="Search workouts or exercises..."
                placeholderTextColor={colors.textSecondary}
                style={{ flex: 1, color: colors.ink, fontSize: 13 }}
              />
            </View>
          </View>

          <View style={styles.chipWrap}>
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <Pressable
                  key={cat}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter category ${cat}`}
                  onPress={() => setCategoryFilter(cat)}
                  style={[styles.selectChip, active && styles.selectChipActive]}
                >
                  <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {defaultCatalogQuery?.isLoading ? (
            <ActivityIndicator color="#E91E63" />
          ) : (
            <View style={styles.catalogGrid}>
              {filteredCatalog.map((workout) => {
                const isExpanded = Boolean(expandedWorkoutKeys[workout.key]);
                const visibleExercises = isExpanded
                  ? workout.exercises
                  : workout.exercises.slice(0, 3);
                const isSelectedForAssign = selectedWorkoutKey === workout.key;
                return (
                  <View
                    key={workout.key}
                    style={[
                      styles.catalogCard,
                      isSelectedForAssign && styles.catalogCardActive,
                    ]}
                  >
                    <WorkoutLibraryCardSvg
                      workoutKey={workout.key}
                      category={workout.category}
                      title={workout.title}
                      dark={isDark}
                    />
                    <View style={{ gap: 8, zIndex: 1 }}>
                      <View style={styles.catalogTopRow}>
                        <View style={styles.categoryBadge}>
                          <Text style={styles.categoryBadgeText}>{workout.category}</Text>
                        </View>
                        <Text style={styles.durationText}>
                          {`${workout.duration_minutes} min • ${workout.exercise_count} exercises`}
                        </Text>
                      </View>
                      <Text style={styles.catalogTitle}>{workout.title}</Text>
                      <Text style={styles.catalogGoal}>
                        {`${workout.goal} • ${workout.level}`}
                        {workout.default_days.length > 0
                          ? ` • Default: ${workout.default_days.map((d) => d.slice(0, 3)).join(", ")}`
                          : ""}
                      </Text>

                      <View style={styles.exercisePreviewList}>
                        {visibleExercises.map((ex, idx) => (
                          <View key={`${workout.key}-${ex.slug}-${idx}`} style={styles.exercisePreviewRow}>
                            <Text style={styles.exercisePreviewName} numberOfLines={1}>
                              {`${idx + 1}. ${ex.name}`}
                            </Text>
                            <Text style={styles.exercisePreviewSets}>
                              {`${ex.sets} × ${ex.reps}`}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    <View style={[styles.catalogFooter, { zIndex: 1 }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          isExpanded
                            ? `Hide exercises for ${workout.title}`
                            : `View all exercises for ${workout.title}`
                        }
                        onPress={() =>
                          setExpandedWorkoutKeys((prev) => ({
                            ...prev,
                            [workout.key]: !isExpanded,
                          }))
                        }
                        style={styles.secondaryBtn}
                      >
                        <Text style={styles.secondaryBtnText}>
                          {isExpanded ? "Show Less" : `All ${workout.exercise_count} Exercises`}
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Assign ${workout.title} day-wise`}
                        onPress={() => handlePickWorkoutForAssign(workout)}
                        style={styles.primarySmallBtn}
                      >
                        <Ionicons name="calendar-outline" size={13} color="#FFFFFF" />
                        <Text style={styles.primarySmallBtnText}>Assign Days</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      );

      return (
        <Screen scroll topInset={0} horizontalInset={0} contentContainerStyle={styles.screen}>
          {/* Top Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Workout Plans</Text>
              <Text style={styles.subtitle}>
                All 12 workouts, day-wise member assignment & automatic default workout fallback
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create New Plan"
              style={styles.createButton}
              onPress={() => {
                setActiveTab("assigned");
                setCreateRequest((value) => value + 1);
              }}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={styles.createButtonText}>Create New Plan</Text>
            </Pressable>
          </View>

          {/* KPI Cards */}
          <View style={styles.stats}>
            <View style={styles.stat}>
              <View style={styles.statTop}>
                <View style={[styles.statIcon, { backgroundColor: "rgba(233, 30, 99, 0.12)" }]}>
                  <DumbbellSvg size={18} color="#E91E63" />
                </View>
                <View style={[styles.statPill, { backgroundColor: "rgba(52, 199, 89, 0.12)", borderColor: "rgba(52, 199, 89, 0.25)" }]}>
                  <Text style={[styles.statPillText, { color: "#34C759" }]}>Active</Text>
                </View>
              </View>
              <View>
                <Text style={styles.statLabel}>Total Active Plans</Text>
                <Text style={styles.statValue}>{totalActivePlans}</Text>
              </View>
            </View>

            <View style={styles.stat}>
              <View style={styles.statTop}>
                <View style={[styles.statIcon, { backgroundColor: "rgba(52, 199, 89, 0.12)" }]}>
                  <ActivitySvg size={18} color="#34C759" />
                </View>
                <View style={[styles.statPill, { backgroundColor: "rgba(52, 199, 89, 0.12)", borderColor: "rgba(52, 199, 89, 0.25)" }]}>
                  <Text style={[styles.statPillText, { color: "#34C759" }]}>Live</Text>
                </View>
              </View>
              <View>
                <Text style={styles.statLabel}>Assigned Members</Text>
                <Text style={styles.statValue}>{assignedMembers}</Text>
              </View>
            </View>

            <View style={styles.stat}>
              <View style={styles.statTop}>
                <View style={[styles.statIcon, { backgroundColor: "rgba(0, 122, 255, 0.12)" }]}>
                  <Ionicons name="library-outline" size={18} color="#007AFF" />
                </View>
                <View style={[styles.statPill, { backgroundColor: "rgba(0, 122, 255, 0.12)", borderColor: "rgba(0, 122, 255, 0.25)" }]}>
                  <Text style={[styles.statPillText, { color: "#007AFF" }]}>Catalog</Text>
                </View>
              </View>
              <View>
                <Text style={styles.statLabel}>Workout Library</Text>
                <Text style={styles.statValue}>{catalogWorkouts.length || 12}</Text>
              </View>
            </View>

            <View style={styles.stat}>
              <View style={styles.statTop}>
                <View style={[styles.statIcon, { backgroundColor: "rgba(233, 30, 99, 0.12)" }]}>
                  <FlameSvg size={18} color="#E91E63" />
                </View>
                <View style={[styles.statPill, { backgroundColor: "rgba(233, 30, 99, 0.12)", borderColor: "rgba(233, 30, 99, 0.25)" }]}>
                  <Text style={[styles.statPillText, { color: "#E91E63" }]}>All Plans</Text>
                </View>
              </View>
              <View>
                <Text style={styles.statLabel}>Total Plans</Text>
                <Text style={styles.statValue}>{totalPlans}</Text>
              </View>
            </View>
          </View>

          {/* Section Switcher */}
          <View style={styles.tabRow} accessibilityRole="tablist">
            {(
              [
                ["planner", "calendar-outline", "Day-Wise Planner & Workouts"],
                ["library", "barbell-outline", `All Workouts (${catalogWorkouts.length || 12})`],
                ["assigned", "list-outline", `Assigned Routines (${totalPlans})`],
              ] as const
            ).map(([key, icon, label]) => {
              const selected = activeTab === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => setActiveTab(key)}
                  style={[styles.tabPill, selected && styles.tabPillActive]}
                >
                  <Ionicons name={icon} size={15} color={selected ? "#FFFFFF" : colors.textSecondary} />
                  <Text style={[styles.tabPillText, selected && styles.tabPillTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* TAB 1: DAY-WISE MEMBER PLANNER + ALL 12 WORKOUTS */}
          {activeTab === "planner" ? (
            <>
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.kicker}>DAY-WISE ASSIGNMENT</Text>
                    <Text style={styles.panelTitle}>Member Weekly Schedule (Mon–Sun)</Text>
                    <Text style={styles.panelSubtitle}>
                      Assign workouts for specific weekdays. Any day without a trainer/owner assignment automatically displays the member&apos;s Default Workout.
                    </Text>
                  </View>
                  {memberSchedule ? (
                    <View
                      style={[
                        styles.statPill,
                        {
                          backgroundColor:
                            memberSchedule.source === "trainer"
                              ? "rgba(52, 199, 89, 0.14)"
                              : memberSchedule.source === "hybrid"
                                ? "rgba(233, 30, 99, 0.14)"
                                : "rgba(0, 122, 255, 0.14)",
                          borderColor:
                            memberSchedule.source === "trainer"
                              ? "rgba(52, 199, 89, 0.35)"
                              : memberSchedule.source === "hybrid"
                                ? "rgba(233, 30, 99, 0.35)"
                                : "rgba(0, 122, 255, 0.35)",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statPillText,
                          {
                            color:
                              memberSchedule.source === "trainer"
                                ? "#34C759"
                                : memberSchedule.source === "hybrid"
                                  ? "#E91E63"
                                  : "#007AFF",
                          },
                        ]}
                      >
                        {memberSchedule.active_program_name ?? memberSchedule.source.toUpperCase()}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Member Selector */}
                <View style={{ gap: 8 }}>
                  <Text style={styles.fieldLabel}>1. Select Member</Text>
                  {membersQuery?.isLoading ? (
                    <ActivityIndicator color="#E91E63" />
                  ) : members.length === 0 ? (
                    <Text style={styles.panelSubtitle}>No active members found in this gym yet.</Text>
                  ) : (
                    <View style={styles.chipWrap}>
                      {members.slice(0, 20).map((m) => {
                        const active = m.id === selectedMemberId;
                        const label = `${m.first_name} ${m.last_name}`.trim() || m.member_code;
                        return (
                          <Pressable
                            key={m.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Select member ${label}`}
                            onPress={() => {
                              setSelectedMemberId(m.id);
                              setAssignBanner(null);
                            }}
                            style={[styles.selectChip, active && styles.selectChipActive]}
                          >
                            <Ionicons
                              name="person-outline"
                              size={13}
                              color={active ? "#E91E63" : colors.textSecondary}
                            />
                            <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* Live Mon-Sun Schedule for Selected Member (Week Switcher + Subscription Window) */}
                {selectedMemberId ? (
                  <View style={{ gap: 10 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      <Text style={styles.fieldLabel}>
                        {`2. ${selectedMember?.first_name ?? "Member"}'s Weekly Schedule (Assigned vs Default Fallback)`}
                      </Text>

                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {memberSchedule?.subscription_end_date ? (
                          <View
                            style={[
                              styles.statPill,
                              {
                                backgroundColor:
                                  memberSchedule.subscription_status === "expired"
                                    ? "rgba(255, 59, 48, 0.14)"
                                    : "rgba(52, 199, 89, 0.14)",
                                borderColor:
                                  memberSchedule.subscription_status === "expired"
                                    ? "rgba(255, 59, 48, 0.35)"
                                    : "rgba(52, 199, 89, 0.35)",
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statPillText,
                                {
                                  color:
                                    memberSchedule.subscription_status === "expired"
                                      ? "#FF3B30"
                                      : "#34C759",
                                },
                              ]}
                            >
                              {memberSchedule.subscription_status === "expired"
                                ? `Sub Expired (${memberSchedule.subscription_end_date})`
                                : `Sub Valid Until ${memberSchedule.subscription_end_date} (${memberSchedule.subscription_days_remaining ?? 0}d left)`}
                            </Text>
                          </View>
                        ) : null}

                        {setScheduleWeekOffset ? (
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Previous member schedule week"
                              disabled={scheduleWeekOffset <= 0}
                              onPress={() => setScheduleWeekOffset(Math.max(0, scheduleWeekOffset - 1))}
                              style={[
                                styles.secondaryBtn,
                                scheduleWeekOffset <= 0 ? { opacity: 0.4 } : null,
                              ]}
                            >
                              <Text style={styles.secondaryBtnText}>← Prev Week</Text>
                            </Pressable>
                            <Text style={{ color: colors.ink, fontSize: 12, fontWeight: "700" }}>
                              {memberSchedule
                                ? `${
                                    scheduleWeekOffset === 0
                                      ? "This Week"
                                      : scheduleWeekOffset === 1
                                        ? "Next Week"
                                        : `Week ${scheduleWeekOffset + 1}`
                                  } (${memberSchedule.week_start} – ${memberSchedule.week_end})`
                                : "This Week"}
                            </Text>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Next member schedule week"
                              disabled={scheduleWeekOffset >= maxWeekOffset}
                              onPress={() =>
                                setScheduleWeekOffset(Math.min(maxWeekOffset, scheduleWeekOffset + 1))
                              }
                              style={[
                                styles.secondaryBtn,
                                scheduleWeekOffset >= maxWeekOffset ? { opacity: 0.4 } : null,
                              ]}
                            >
                              <Text style={styles.secondaryBtnText}>Next Week →</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    {memberScheduleQuery?.isLoading ? (
                      <ActivityIndicator color="#E91E63" />
                    ) : memberSchedule ? (
                      <>
                        <Text style={styles.panelSubtitle}>{memberSchedule.selection_reason}</Text>
                        <View style={styles.weekGrid}>
                          {memberSchedule.weekly_schedule.map((slot) => {
                            const dayKey = slot.day as WeekdayName;
                            const isExpiredSlot =
                              slot.source === "expired" || slot.is_subscription_valid === false;
                            const isPickedForAssign =
                              assignScope === "dates"
                                ? Boolean(slot.workout_date && selectedDates.includes(slot.workout_date))
                                : selectedDays.includes(dayKey);
                            const isAssigned = slot.source === "trainer";
                            const isDefault =
                              slot.source === "default" ||
                              (!slot.source && !slot.is_rest_day && !memberSchedule.has_trainer_workouts);
                            const badgeLabel = isExpiredSlot
                              ? "Sub Ended"
                              : isAssigned
                                ? slot.assignment_scope === "date"
                                  ? "Assigned · Date"
                                  : slot.assignment_scope === "week"
                                    ? "Assigned · Week"
                                    : "Assigned"
                                : isDefault
                                  ? "Default"
                                  : "Rest";
                            return (
                              <Pressable
                                key={`${slot.day}-${slot.workout_date ?? ""}`}
                                accessibilityRole="button"
                                accessibilityLabel={`Toggle ${slot.day}${slot.date_label ? ` ${slot.date_label}` : ""} (${slot.workout_title})`}
                                disabled={isExpiredSlot}
                                onPress={() => {
                                  if (assignScope === "dates" && slot.workout_date) {
                                    toggleSpecificDate(slot.workout_date);
                                  } else {
                                    toggleDay(dayKey);
                                  }
                                }}
                                style={[
                                  styles.dayCard,
                                  isAssigned
                                    ? styles.dayCardAssigned
                                    : isDefault
                                      ? styles.dayCardDefault
                                      : null,
                                  isPickedForAssign && styles.dayCardSelected,
                                  isExpiredSlot && { opacity: 0.55 },
                                ]}
                              >
                                <View style={styles.dayCardTop}>
                                  <Text style={styles.dayShort}>
                                    {slot.date_label ? `${slot.short_day} · ${slot.date_label}` : slot.short_day}
                                  </Text>
                                  <View
                                    style={[
                                      styles.sourceBadge,
                                      isAssigned
                                        ? styles.sourceBadgeAssigned
                                        : isDefault
                                          ? styles.sourceBadgeDefault
                                          : styles.sourceBadgeRest,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.sourceBadgeText,
                                        {
                                          color: isExpiredSlot
                                            ? "#FF3B30"
                                            : isAssigned
                                              ? "#34C759"
                                              : isDefault
                                                ? "#007AFF"
                                                : colors.textSecondary,
                                        },
                                      ]}
                                    >
                                      {badgeLabel}
                                    </Text>
                                  </View>
                                </View>
                                <Text style={styles.dayWorkoutTitle} numberOfLines={2}>
                                  {slot.workout_title}
                                </Text>
                                <Text style={styles.dayWorkoutMeta} numberOfLines={1}>
                                  {isExpiredSlot
                                    ? "Outside subscription"
                                    : slot.is_rest_day
                                      ? "Recovery Day"
                                      : `${slot.duration_minutes} min • ${slot.focus}`}
                                </Text>
                                {isAssigned && slot.workout_plan_uuid ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Remove assigned workout on ${slot.day}`}
                                    onPress={(ev: any) => {
                                      ev?.stopPropagation?.();
                                      handleRevertAssignedDay(slot.workout_plan_uuid!, slot.day);
                                    }}
                                    style={styles.revertBtn}
                                  >
                                    <Ionicons name="trash-outline" size={11} color="#FF3B30" />
                                    <Text style={styles.revertBtnText}>Revert to Default</Text>
                                  </Pressable>
                                ) : null}
                              </Pressable>
                            );
                          })}
                        </View>
                      </>
                    ) : null}
                  </View>
                ) : null}

                {/* Day-Wise, Date-Wise & Week-Wise Assignment Form */}
                <View style={styles.assignBox}>
                  <View style={{ gap: 8 }}>
                    <Text style={styles.fieldLabel}>3. Choose Workout Type to Assign</Text>
                    <View style={styles.chipWrap}>
                      {catalogWorkouts.map((wk) => {
                        const active = wk.key === selectedWorkoutKey;
                        return (
                          <Pressable
                            key={wk.key}
                            accessibilityRole="button"
                            accessibilityLabel={`Choose workout ${wk.title}`}
                            onPress={() => setSelectedWorkoutKey(wk.key)}
                            style={[styles.selectChip, active && styles.selectChipActive]}
                          >
                            <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                              {wk.title}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Assignment Scope: Specific Date(s) | Specific Week | Every Week */}
                  <View style={{ gap: 8 }}>
                    <Text style={styles.fieldLabel}>4. Assignment Scope (Date / Week / Recurring)</Text>
                    <View style={styles.chipWrap}>
                      {(
                        [
                          ["dates", "Specific Date(s)"],
                          ["week", "Selected Week / Date Range"],
                          ["recurring", "Every Week (Recurring)"],
                        ] as const
                      ).map(([mode, label]) => {
                        const active = assignScope === mode;
                        return (
                          <Pressable
                            key={mode}
                            accessibilityRole="button"
                            accessibilityLabel={`Assignment scope ${label}`}
                            onPress={() => {
                              setAssignScope(mode);
                              if (mode === "week" && memberSchedule) {
                                setRangeStartInput(memberSchedule.week_start);
                                setRangeEndInput(memberSchedule.week_end);
                              }
                            }}
                            style={[styles.selectChip, active && styles.selectChipActive]}
                          >
                            <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {assignScope === "dates" ? (
                    <View style={{ gap: 8 }}>
                      <Text style={styles.fieldLabel}>
                        5. Pick Specific Calendar Date(s) (Other Valid Days Show Default Workouts)
                      </Text>
                      {upcomingValidDays.length > 0 ? (
                        <View style={styles.chipWrap}>
                          {upcomingValidDays.slice(0, 14).map((slot) => {
                            const active = selectedDates.includes(slot.workout_date);
                            return (
                              <Pressable
                                key={slot.workout_date}
                                accessibilityRole="button"
                                accessibilityLabel={`Select date ${slot.workout_date}`}
                                onPress={() => toggleSpecificDate(slot.workout_date)}
                                style={[styles.selectChip, active && styles.selectChipActive]}
                              >
                                <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                                  {`${slot.short_day} ${slot.date_label}`}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}

                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <TextInput
                          value={customDateInput}
                          onChangeText={setCustomDateInput}
                          placeholder="YYYY-MM-DD (e.g. 2026-12-15)"
                          placeholderTextColor={colors.textSecondary}
                          style={{
                            minWidth: 210,
                            height: 38,
                            paddingHorizontal: 10,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                            color: colors.ink,
                            fontSize: 13,
                          }}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Add specific workout date"
                          onPress={handleAddCustomDate}
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryBtnText}>+ Add Date</Text>
                        </Pressable>
                        {selectedDates.length > 0 ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => setSelectedDates([])}
                            style={styles.revertBtn}
                          >
                            <Text style={styles.revertBtnText}>Clear ({selectedDates.length})</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ) : (
                    <>
                      {assignScope === "week" ? (
                        <View style={{ gap: 8 }}>
                          <Text style={styles.fieldLabel}>
                            5. Active Week / Date Range (Only Days Inside This Range Get Trainer Workout)
                          </Text>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                            <TextInput
                              value={rangeStartInput || (memberSchedule?.week_start ?? "")}
                              onChangeText={setRangeStartInput}
                              placeholder="Starts YYYY-MM-DD"
                              placeholderTextColor={colors.textSecondary}
                              style={{
                                minWidth: 160,
                                height: 38,
                                paddingHorizontal: 10,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: colors.border,
                                backgroundColor: colors.surface,
                                color: colors.ink,
                                fontSize: 13,
                              }}
                            />
                            <Text style={styles.panelSubtitle}>to</Text>
                            <TextInput
                              value={rangeEndInput || (memberSchedule?.week_end ?? "")}
                              onChangeText={setRangeEndInput}
                              placeholder="Ends YYYY-MM-DD"
                              placeholderTextColor={colors.textSecondary}
                              style={{
                                minWidth: 160,
                                height: 38,
                                paddingHorizontal: 10,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: colors.border,
                                backgroundColor: colors.surface,
                                color: colors.ink,
                                fontSize: 13,
                              }}
                            />
                            {memberSchedule ? (
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  setRangeStartInput(memberSchedule.week_start);
                                  setRangeEndInput(memberSchedule.week_end);
                                }}
                                style={styles.secondaryBtn}
                              >
                                <Text style={styles.secondaryBtnText}>Use Viewed Week</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                      ) : null}

                      <View style={{ gap: 8 }}>
                        <Text style={styles.fieldLabel}>
                          {assignScope === "week" ? "6. Choose Days in Selected Week (Mon–Sun)" : "5. Choose Days (Mon–Sun)"}
                        </Text>
                        <View style={styles.chipWrap}>
                          {ALL_WEEKDAYS.map((day) => {
                            const active = selectedDays.includes(day);
                            return (
                              <Pressable
                                key={day}
                                accessibilityRole="button"
                                accessibilityLabel={`Select day ${day}`}
                                onPress={() => toggleDay(day)}
                                style={[styles.selectChip, active && styles.selectChipActive]}
                              >
                                <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                                  {day.slice(0, 3)}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    </>
                  )}

                  {!isTrainer && trainers.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      <Text style={styles.fieldLabel}>Optional: Assign Trainer</Text>
                      <View style={styles.chipWrap}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setSelectedTrainerId(null)}
                          style={[styles.selectChip, selectedTrainerId === null && styles.selectChipActive]}
                        >
                          <Text
                            style={[
                              styles.selectChipText,
                              selectedTrainerId === null && styles.selectChipTextActive,
                            ]}
                          >
                            Member&apos;s Trainer / Gym Default
                          </Text>
                        </Pressable>
                        {trainers.map((tr) => {
                          const active = selectedTrainerId === tr.id;
                          return (
                            <Pressable
                              key={tr.id}
                              accessibilityRole="button"
                              onPress={() => setSelectedTrainerId(tr.id)}
                              style={[styles.selectChip, active && styles.selectChipActive]}
                            >
                              <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                                {tr.full_name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {assignBanner ? (
                    <View
                      style={[
                        styles.noticeBox,
                        assignBanner.tone === "success" ? styles.noticeSuccess : styles.noticeError,
                      ]}
                    >
                      <Text style={styles.noticeText}>{assignBanner.text}</Text>
                    </View>
                  ) : null}

                  <View style={styles.assignActionRow}>
                    <Text style={styles.panelSubtitle}>
                      {selectedWorkoutTemplate && assignScope === "dates" && selectedDates.length > 0
                        ? `Assigning "${selectedWorkoutTemplate.title}" for date(s): ${selectedDates.join(", ")}`
                        : selectedWorkoutTemplate && selectedDays.length > 0
                          ? `Assigning "${selectedWorkoutTemplate.title}" on ${selectedDays.join(", ")}${
                              assignScope === "week" && effectiveWeekStart && effectiveWeekEnd
                                ? ` (${effectiveWeekStart} – ${effectiveWeekEnd})`
                                : ""
                            }`
                          : assignScope === "dates"
                            ? "Select a member, workout, and at least one calendar date"
                            : "Select a member, workout, and at least one day"}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Assign Workout to Selected Days"
                      disabled={!canSubmitAssign}
                      onPress={handleAssignDayWise}
                      style={[
                        styles.assignSubmitBtn,
                        !canSubmitAssign && styles.assignSubmitBtnDisabled,
                      ]}
                    >
                      <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.assignSubmitText}>
                        {assignDayWiseMutation?.isPending
                          ? "Assigning..."
                          : assignScope === "dates"
                            ? "Assign Workout to Selected Dates"
                            : assignScope === "week"
                              ? "Assign Workout for Selected Week"
                              : "Assign Workout to Selected Days"}
                      </Text>
                    </Pressable>
                  </View>

                  {/* 1-Click Full Weekly Program Assignment */}
                  {catalogPrograms.length > 0 ? (
                    <View style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                      <Text style={styles.fieldLabel}>Or Assign Complete Weekly Program (1-Click)</Text>
                      <View style={styles.chipWrap}>
                        {catalogPrograms.map((prog) => (
                          <Pressable
                            key={prog.program_key}
                            accessibilityRole="button"
                            accessibilityLabel={`Assign full program ${prog.name}`}
                            disabled={!selectedMemberId || Boolean(assignWeeklyProgramMutation?.isPending)}
                            onPress={() => handleAssignFullProgram(prog.program_key, prog.name)}
                            style={styles.secondaryBtn}
                          >
                            <Text style={styles.secondaryBtnText}>
                              {`${prog.name} (${prog.sessions_per_week}d/wk)`}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* All 12 Default Workouts right below the Day-Wise Planner */}
              {renderCatalogSection()}
            </>
          ) : activeTab === "library" ? (
            renderCatalogSection()
          ) : (
            /* TAB 3: ASSIGNED WORKOUT ROUTINES (CRUD) */
            <ResourceCrudPanel
              config={workoutPlanConfig}
              createRequest={createRequest}
            />
          )}
        </Screen>
      );
    }
  }
}

export function StatView({
  model,
}: {
  model: ReturnType<typeof useStatPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { tone, icon, label, value, detail } = model.props;
      const { colors } = useAppTheme();
      const styles = createStyles(colors);

      return (
        <View style={styles.stat}>
          <View style={styles.statTop}>
            <View style={[styles.statIcon, { backgroundColor: `${tone}18` }]}>
              <Ionicons name={icon} size={20} color={tone} />
            </View>
            <View
              style={[
                styles.statPill,
                {
                  backgroundColor: `${tone}18`,
                  borderColor: `${tone}33`,
                },
              ]}
            >
              <Text style={[styles.statPillText, { color: tone }]}>{detail}</Text>
            </View>
          </View>
          <View>
            <Text style={styles.statLabel}>{label}</Text>
            <Text style={styles.statValue}>{value}</Text>
          </View>
        </View>
      );
    }
  }
}
