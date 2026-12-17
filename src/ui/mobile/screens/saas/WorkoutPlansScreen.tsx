import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { Screen } from "../../components/Screen";
import { ResourceCrudPanel } from "../../../../features/operations/ResourceCrudPanel";
import { workoutPlanConfig } from "../../../../features/operations/resourceConfigs";
import { getApiErrorMessage } from "../../../../services/api/client";
import { createStyles } from "../../styles/screens/saas/WorkoutPlansScreen.styles";
import type {
  useWorkoutPlansScreenPresentation,
  useStatPresentation,
} from "../../../../screens/saas/WorkoutPlansScreen";
import type {
  DefaultWorkoutTemplate,
  WeekdayName,
  WorkoutPlan,
} from "../../../../types/saas";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import { WorkoutLibraryCardSvg } from "../../../../components/WorkoutLibraryCardSvg";

type MobileOwnerTab = "planner" | "library" | "assigned";
type MobileAssignScope = "recurring" | "week" | "dates";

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

function extractPlanDayLabel(plan: WorkoutPlan): string | null {
  if (!Array.isArray(plan.sessions)) return null;
  const parts: string[] = [];
  for (const s of plan.sessions) {
    if (!s || typeof s !== "object") continue;
    const rec = s as Record<string, unknown>;
    if (Array.isArray(rec.dates) && rec.dates.length > 0) {
      parts.push(rec.dates.map((d) => String(d ?? "").trim()).filter(Boolean).join(", "));
    } else if (typeof rec.date === "string" && rec.date.trim()) {
      parts.push(rec.date.trim());
    }
    if (typeof rec.day === "string" && rec.day.trim()) {
      parts.push(rec.day.trim());
    }
  }
  if (plan.starts_at || plan.ends_at) {
    parts.push(`${plan.starts_at ?? "Start"} → ${plan.ends_at ?? "Ongoing"}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function WorkoutPlansScreenView({
  model,
}: {
  model: ReturnType<typeof useWorkoutPlansScreenPresentation>;
}): React.ReactNode {
  const insets = useSafeAreaInsets();
  const { isSmallPhone } = useResponsiveLayout();

  const [activeTab, setActiveTab] = useState<MobileOwnerTab>("planner");
  const [search, setSearch] = useState("");
  const [librarySearch, setLibrarySearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [selectedWorkoutKey, setSelectedWorkoutKey] = useState("back");
  const [assignScope, setAssignScope] = useState<MobileAssignScope>("recurring");
  const [selectedDays, setSelectedDays] = useState<WeekdayName[]>(["Tuesday"]);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [customDateInput, setCustomDateInput] = useState("");
  const [rangeStartInput, setRangeStartInput] = useState("");
  const [rangeEndInput, setRangeEndInput] = useState("");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const isView2 =
    model != null && typeof model === "object" && "kind" in model && model.kind !== "view1";
  const rawProps = isView2 ? model.props : null;
  const rawColors = rawProps?.colors;
  const styles = useMemo(() => (rawColors ? createStyles(rawColors) : null), [rawColors]);
  const isRefreshing = Boolean(
    rawProps?.plansQuery?.isFetching ||
      rawProps?.defaultCatalogQuery?.isFetching ||
      rawProps?.memberScheduleQuery?.isFetching,
  );

  const plans = useMemo(() => rawProps?.plansQuery?.data ?? [], [rawProps?.plansQuery?.data]);
  const catalogWorkouts: DefaultWorkoutTemplate[] = useMemo(
    () => rawProps?.defaultCatalogQuery?.data?.workouts ?? [],
    [rawProps?.defaultCatalogQuery?.data?.workouts],
  );
  const catalogPrograms = useMemo(
    () => rawProps?.defaultCatalogQuery?.data?.programs ?? [],
    [rawProps?.defaultCatalogQuery?.data?.programs],
  );
  const members = useMemo(() => rawProps?.membersQuery?.data ?? [], [rawProps?.membersQuery?.data]);
  const memberSchedule = rawProps?.memberScheduleQuery?.data ?? null;
  const selectedMember = members.find((m) => m.id === rawProps?.selectedMemberId) ?? null;

  const activePlansCount = useMemo(() => plans.filter((item) => item.is_active).length, [plans]);
  const assignedMembersCount = useMemo(
    () => new Set(plans.map((item) => item.member_id).filter(Boolean)).size,
    [plans],
  );

  const filteredPlans = useMemo(() => {
    if (!search.trim()) return plans;
    const q = search.trim().toLowerCase();
    return plans.filter(
      (item) =>
        (item.title || "").toLowerCase().includes(q) ||
        (item.goal || "").toLowerCase().includes(q) ||
        (item.level || "").toLowerCase().includes(q) ||
        (item.member_name || "").toLowerCase().includes(q) ||
        (item.trainer_name || "").toLowerCase().includes(q) ||
        (item.gym_name || "").toLowerCase().includes(q),
    );
  }, [plans, search]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(catalogWorkouts.map((w) => w.category)))],
    [catalogWorkouts],
  );

  const filteredCatalog = useMemo(() => {
    return catalogWorkouts.filter((w) => {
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
  }, [catalogWorkouts, categoryFilter, librarySearch]);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  if (model.kind === "view1") return <AccessDeniedScreen />;
  if (!styles) return null;
  const p = model.props;
  const c = p.colors;

  const selectedWorkoutTemplate =
    catalogWorkouts.find((w) => w.key === selectedWorkoutKey) ?? catalogWorkouts[0] ?? null;
  const scheduleWeekOffset: number = p.scheduleWeekOffset ?? memberSchedule?.week_offset ?? 0;
  const maxWeekOffset: number = memberSchedule?.max_week_offset ?? 0;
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

  const toggleDate = (iso: string) => {
    if (!ISO_DATE_RE.test(iso)) return;
    setSelectedDates((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort(),
    );
  };

  const handleAddCustomDate = () => {
    const cleaned = customDateInput.trim();
    if (!ISO_DATE_RE.test(cleaned)) {
      setBanner({ tone: "error", message: "Use YYYY-MM-DD date format." });
      return;
    }
    setBanner(null);
    setSelectedDates((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned].sort()));
    setCustomDateInput("");
  };

  const openCreateForm = () => {
    p.setEditRecordId?.(null);
    p.setFormModalOpen?.(true);
    p.setCreateRequest?.((val: number) => val + 1);
  };

  const openEditForm = (plan: WorkoutPlan) => {
    p.setEditRecordId?.(plan.id);
    p.setFormModalOpen?.(true);
  };

  const handleDeletePlan = (plan: WorkoutPlan) => {
    Alert.alert(
      "Deactivate Plan",
      `Are you sure you want to deactivate "${plan.title}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: () => {
            p.deletePlanMutation?.mutate(plan.id, {
              onSuccess: () => {
                setBanner({
                  tone: "success",
                  message: "Workout plan deactivated. Unassigned days now show default workouts.",
                });
              },
              onError: (err: unknown) => {
                setBanner({ tone: "error", message: getApiErrorMessage(err) });
              },
            });
          },
        },
      ],
    );
  };

  const canSubmitAssign = Boolean(
    p.selectedMemberId &&
      selectedWorkoutTemplate &&
      !p.assignDayWiseMutation?.isPending &&
      (assignScope === "dates" ? selectedDates.length > 0 : selectedDays.length > 0),
  );

  const handleAssignDayWise = () => {
    if (!canSubmitAssign || !p.selectedMemberId || !selectedWorkoutTemplate) return;
    setBanner(null);
    if (assignScope === "dates") {
      p.assignDayWiseMutation?.mutate(
        {
          member_id: p.selectedMemberId,
          workout_key: selectedWorkoutTemplate.key,
          specific_dates: selectedDates,
        },
        {
          onSuccess: (created) => {
            setBanner({
              tone: "success",
              message: `Assigned "${created.title}" for ${selectedDates.join(", ")}. Other valid days keep default workouts.`,
            });
          },
          onError: (err) => {
            setBanner({ tone: "error", message: getApiErrorMessage(err) });
          },
        },
      );
      return;
    }
    const useWeekBounds = assignScope === "week";
    p.assignDayWiseMutation?.mutate(
      {
        member_id: p.selectedMemberId,
        workout_key: selectedWorkoutTemplate.key,
        days: selectedDays,
        ...(useWeekBounds && effectiveWeekStart ? { starts_at: effectiveWeekStart } : {}),
        ...(useWeekBounds && effectiveWeekEnd ? { ends_at: effectiveWeekEnd } : {}),
      },
      {
        onSuccess: (created) => {
          setBanner({
            tone: "success",
            message: `Assigned "${created.title}" on ${selectedDays.join(", ")}${
              useWeekBounds && effectiveWeekStart && effectiveWeekEnd
                ? ` (${effectiveWeekStart} – ${effectiveWeekEnd})`
                : ""
            }. Unassigned days keep default workouts.`,
          });
        },
        onError: (err) => {
          setBanner({ tone: "error", message: getApiErrorMessage(err) });
        },
      },
    );
  };

  const handleAssignProgram = (
    programKey: "body_part_1x" | "ppl_2x" | "upper_lower_2x" | "full_body_3x",
    programName: string,
  ) => {
    if (!p.selectedMemberId) return;
    setBanner(null);
    const useWeekBounds = assignScope === "week";
    p.assignWeeklyProgramMutation?.mutate(
      {
        member_id: p.selectedMemberId,
        program_key: programKey,
        ...(useWeekBounds && effectiveWeekStart ? { starts_at: effectiveWeekStart } : {}),
        ...(useWeekBounds && effectiveWeekEnd ? { ends_at: effectiveWeekEnd } : {}),
      },
      {
        onSuccess: (list) => {
          setBanner({
            tone: "success",
            message: `Assigned ${programName} (${list.length} day-wise workouts${
              useWeekBounds && effectiveWeekStart && effectiveWeekEnd
                ? ` for ${effectiveWeekStart} – ${effectiveWeekEnd}`
                : ""
            }).`,
          });
        },
        onError: (err) => {
          setBanner({ tone: "error", message: getApiErrorMessage(err) });
        },
      },
    );
  };

  const handleSelectFromLibrary = (wk: DefaultWorkoutTemplate) => {
    setSelectedWorkoutKey(wk.key);
    const validDefaults = (wk.default_days ?? []).filter((d): d is WeekdayName =>
      ALL_WEEKDAYS.includes(d as WeekdayName),
    );
    if (validDefaults.length > 0) setSelectedDays(validDefaults);
    setBanner(null);
    setActiveTab("planner");
  };

  if (p.formModalOpen) {
    return (
      <Screen
        scroll
        keyboard
        maxWidth="dashboard"
        contentContainerStyle={{ gap: 20, paddingBottom: 48, backgroundColor: c.background }}
      >
        <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: Math.max(insets.top + 6, 12) }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to workout plans"
            onPress={() => {
              p.setFormModalOpen?.(false);
              p.setEditRecordId?.(null);
            }}
            style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
          >
            <Ionicons name="chevron-back" size={22} color={c.primary} />
            <Text style={{ color: c.primary, fontSize: 16, fontWeight: "600" }}>Workout plans</Text>
          </Pressable>
          <Text
            accessibilityRole="header"
            style={{ color: c.ink, fontSize: 26, lineHeight: 32, fontWeight: "800", letterSpacing: -0.5 }}
          >
            {p.editRecordId ? "Edit workout plan" : "Create workout plan"}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>
            Assign a client, schedule, and exercises for this workout plan.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <ResourceCrudPanel
            config={workoutPlanConfig}
            formOnly
            createRequest={p.createRequest}
            editRecordId={p.editRecordId}
            onEditRecordOpened={() => undefined}
            onFormClosed={() => {
              p.setFormModalOpen?.(false);
              p.setEditRecordId?.(null);
            }}
            onRecordSaved={() => {
              void p.plansQuery?.refetch();
              void p.memberScheduleQuery?.refetch();
            }}
          />
        </View>
      </Screen>
    );
  }

  const renderLibraryCards = () => (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionKicker}>WORKOUT LIBRARY</Text>
      <Text style={styles.sectionTitle}>{`All Default Workouts (${catalogWorkouts.length})`}</Text>
      <Text style={styles.sectionSubtitle}>
        Browse all workout types and tap &ldquo;Assign Days&rdquo; to schedule any workout for a member.
      </Text>

      <View style={[styles.searchBar, { backgroundColor: c.background, borderColor: c.border, marginBottom: 4 }]}>
        <Ionicons name="search" size={16} color={c.textSecondary} />
        <TextInput
          placeholder="Search workouts or exercises..."
          placeholderTextColor={c.textPlaceholder}
          value={librarySearch}
          onChangeText={setLibrarySearch}
          style={[styles.searchInput, { color: c.ink }]}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {categories.map((cat) => {
          const active = categoryFilter === cat;
          return (
            <Pressable
              key={cat}
              accessibilityRole="button"
              accessibilityLabel={`Filter category ${cat}`}
              onPress={() => setCategoryFilter(cat)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {p.defaultCatalogQuery?.isLoading ? (
        <ActivityIndicator color="#E91E63" />
      ) : (
        filteredCatalog.map((wk) => {
          const expanded = Boolean(expandedKeys[wk.key]);
          const shownExercises = expanded ? wk.exercises : wk.exercises.slice(0, 3);
          return (
            <View
              key={wk.key}
              style={[
                styles.catalogCard,
                selectedWorkoutKey === wk.key && styles.catalogCardSelected,
              ]}
            >
              <WorkoutLibraryCardSvg
                workoutKey={wk.key}
                category={wk.category}
                title={wk.title}
                dark={c.background === "#000000"}
              />
              <View style={[styles.catalogHeaderRow, { zIndex: 1 }]}>
                <View style={styles.catalogCategoryPill}>
                  <Text style={styles.catalogCategoryText}>{wk.category}</Text>
                </View>
                <Text style={styles.catalogMetaText}>
                  {`${wk.duration_minutes}m • ${wk.exercise_count} exercises`}
                </Text>
              </View>
              <Text style={[styles.catalogTitle, { zIndex: 1 }]}>{wk.title}</Text>
              <Text style={[styles.sectionSubtitle, { zIndex: 1 }]}>
                {`${wk.goal} • ${wk.level}`}
              </Text>
              <View style={{ gap: 4, zIndex: 1 }}>
                {shownExercises.map((ex, idx) => (
                  <Text key={`${wk.key}-${ex.slug}-${idx}`} style={styles.catalogMetaText} numberOfLines={1}>
                    {`${idx + 1}. ${ex.name} — ${ex.sets} × ${ex.reps}`}
                  </Text>
                ))}
              </View>
              <View style={[styles.catalogFooterRow, { zIndex: 1 }]}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setExpandedKeys((prev) => ({ ...prev, [wk.key]: !expanded }))
                  }
                  style={styles.smallOutlineBtn}
                >
                  <Text style={styles.smallOutlineBtnText}>
                    {expanded ? "Less" : `All ${wk.exercise_count} Exercises`}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Assign ${wk.title} day-wise`}
                  onPress={() => handleSelectFromLibrary(wk)}
                  style={styles.smallPrimaryBtn}
                >
                  <Ionicons name="calendar-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.smallPrimaryBtnText}>Assign Days</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={styles.screen}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            void p.plansQuery?.refetch();
            void p.defaultCatalogQuery?.refetch();
            void p.memberScheduleQuery?.refetch();
            void p.membersQuery?.refetch();
          }}
          tintColor={c.primary}
        />
      }
    >
      {/* 1. Header Row */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 12) }, isSmallPhone && { flexWrap: "wrap", gap: 10 }]}>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={[styles.title, { color: c.ink }, isSmallPhone && { fontSize: 26 }]}>
            Workout Plans
          </Text>
          <Text style={[styles.subtitle, { color: c.textSecondary }]}>
            {p.isTrainer
              ? "Day-wise routines & automatic default fallbacks for your clients"
              : "All 12 workouts, day-wise member assignment & default fallbacks"}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create New Plan"
          style={[styles.createButton, isSmallPhone && { alignSelf: "flex-start", height: 36, paddingHorizontal: 12 }]}
          onPress={openCreateForm}
        >
          <Ionicons name="add" size={17} color="#FFFFFF" />
          <Text style={styles.createButtonText}>Create New Plan</Text>
        </Pressable>
      </View>

      {banner ? <NoticeBanner message={banner.message} tone={banner.tone} /> : null}
      {p.plansQuery?.error ? (
        <NoticeBanner message={getApiErrorMessage(p.plansQuery.error)} tone="error" />
      ) : null}
      {p.deletePlanMutation?.error ? (
        <NoticeBanner message={getApiErrorMessage(p.deletePlanMutation.error)} tone="error" />
      ) : null}

      {/* 2. 3 KPI Stat Cards Row */}
      <View style={[styles.statsRow, isSmallPhone && { gap: 6 }]}>
        <View style={[styles.statCard, { backgroundColor: c.surface, borderColor: c.border }, isSmallPhone && { padding: 8 }]}>
          <View style={styles.statTop}>
            <View style={[styles.statIconWrap, { backgroundColor: "rgba(233, 30, 99, 0.14)" }, isSmallPhone && { width: 26, height: 26, borderRadius: 13 }]}>
              <Ionicons name="barbell" size={isSmallPhone ? 13 : 16} color={c.primary} />
            </View>
            <View style={[styles.statBadge, { backgroundColor: "rgba(52, 199, 89, 0.14)", borderColor: "rgba(52, 199, 89, 0.3)" }]}>
              <Text numberOfLines={1} style={[styles.statBadgeText, { color: c.success }]}>Active</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.statLabel, { color: c.textSecondary }]}>Active Plans</Text>
          <Text numberOfLines={1} style={[styles.statValue, { color: c.ink }]}>{activePlansCount}</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: c.surface, borderColor: c.border }, isSmallPhone && { padding: 8 }]}>
          <View style={styles.statTop}>
            <View style={[styles.statIconWrap, { backgroundColor: "rgba(52, 199, 89, 0.14)" }, isSmallPhone && { width: 26, height: 26, borderRadius: 13 }]}>
              <Ionicons name="people" size={isSmallPhone ? 13 : 16} color={c.success} />
            </View>
            <View style={[styles.statBadge, { backgroundColor: "rgba(52, 199, 89, 0.14)", borderColor: "rgba(52, 199, 89, 0.3)" }]}>
              <Text numberOfLines={1} style={[styles.statBadgeText, { color: c.success }]}>Clients</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.statLabel, { color: c.textSecondary }]}>Assigned</Text>
          <Text numberOfLines={1} style={[styles.statValue, { color: c.ink }]}>{assignedMembersCount}</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: c.surface, borderColor: c.border }, isSmallPhone && { padding: 8 }]}>
          <View style={styles.statTop}>
            <View style={[styles.statIconWrap, { backgroundColor: "rgba(0, 122, 255, 0.14)" }, isSmallPhone && { width: 26, height: 26, borderRadius: 13 }]}>
              <Ionicons name="layers" size={isSmallPhone ? 13 : 16} color="#007AFF" />
            </View>
            <View style={[styles.statBadge, { backgroundColor: "rgba(0, 122, 255, 0.14)", borderColor: "rgba(0, 122, 255, 0.3)" }]}>
              <Text numberOfLines={1} style={[styles.statBadgeText, { color: "#007AFF" }]}>Library</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.statLabel, { color: c.textSecondary }]}>Workouts</Text>
          <Text numberOfLines={1} style={[styles.statValue, { color: c.ink }]}>{catalogWorkouts.length || 12}</Text>
        </View>
      </View>

      {/* 3. Segmented Switcher */}
      <View style={styles.tabsRow} accessibilityRole="tablist">
        {(
          [
            ["planner", "Day-Wise"],
            ["library", `All ${catalogWorkouts.length || 12}`],
            ["assigned", `Assigned (${plans.length})`],
          ] as const
        ).map(([key, label]) => {
          const active = activeTab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setActiveTab(key)}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* TAB 1: DAY-WISE PLANNER */}
      {activeTab === "planner" && (catalogWorkouts.length > 0 || members.length > 0) ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionKicker}>DAY-WISE ASSIGNMENT</Text>
          <Text style={styles.sectionTitle}>Assign Workouts by Day</Text>
          <Text style={styles.sectionSubtitle}>
            Days without an assigned workout automatically display the member&apos;s Default Workout.
          </Text>

          {members.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>1. Member</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {members.slice(0, 20).map((m) => {
                  const active = m.id === p.selectedMemberId;
                  const label = `${m.first_name} ${m.last_name}`.trim() || m.member_code;
                  return (
                    <Pressable
                      key={m.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Select member ${label}`}
                      onPress={() => p.setSelectedMemberId?.(m.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {memberSchedule ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                <Text style={styles.fieldLabel}>
                  {`2. ${selectedMember?.first_name ?? "Member"}'s Mon–Sun Schedule`}
                </Text>
                {memberSchedule.subscription_end_date ? (
                  <View
                    style={[
                      styles.dayBadge,
                      memberSchedule.subscription_status === "expired"
                        ? styles.dayBadgeRest
                        : styles.dayBadgeAssigned,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayBadgeText,
                        {
                          color:
                            memberSchedule.subscription_status === "expired"
                              ? "#FF3B30"
                              : "#34C759",
                        },
                      ]}
                    >
                      {memberSchedule.subscription_status === "expired"
                        ? `Sub Ended ${memberSchedule.subscription_end_date}`
                        : `Valid until ${memberSchedule.subscription_end_date}`}
                    </Text>
                  </View>
                ) : null}
              </View>

              {p.setScheduleWeekOffset ? (
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous member schedule week"
                    disabled={scheduleWeekOffset <= 0}
                    onPress={() => p.setScheduleWeekOffset(Math.max(0, scheduleWeekOffset - 1))}
                    style={[styles.smallOutlineBtn, scheduleWeekOffset <= 0 && { opacity: 0.4 }]}
                  >
                    <Text style={styles.smallOutlineBtnText}>← Prev</Text>
                  </Pressable>
                  <Text style={{ color: c.ink, fontSize: 11.5, fontWeight: "700", flex: 1, textAlign: "center" }} numberOfLines={1}>
                    {`${
                      scheduleWeekOffset === 0
                        ? "This Week"
                        : scheduleWeekOffset === 1
                          ? "Next Week"
                          : `Week ${scheduleWeekOffset + 1}`
                    } (${memberSchedule.week_start} – ${memberSchedule.week_end})`}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next member schedule week"
                    disabled={scheduleWeekOffset >= maxWeekOffset}
                    onPress={() =>
                      p.setScheduleWeekOffset(Math.min(maxWeekOffset, scheduleWeekOffset + 1))
                    }
                    style={[styles.smallOutlineBtn, scheduleWeekOffset >= maxWeekOffset && { opacity: 0.4 }]}
                  >
                    <Text style={styles.smallOutlineBtnText}>Next →</Text>
                  </Pressable>
                </View>
              ) : null}

              <Text style={styles.sectionSubtitle}>{memberSchedule.selection_reason}</Text>
              <View style={styles.dayGrid}>
                {memberSchedule.weekly_schedule.map((slot) => {
                  const dayKey = slot.day as WeekdayName;
                  const isExpiredSlot =
                    slot.source === "expired" || slot.is_subscription_valid === false;
                  const isAssigned = slot.source === "trainer";
                  const isDefault =
                    slot.source === "default" ||
                    (!slot.source && !slot.is_rest_day && !memberSchedule.has_trainer_workouts);
                  const isSelected =
                    assignScope === "dates"
                      ? Boolean(slot.workout_date && selectedDates.includes(slot.workout_date))
                      : selectedDays.includes(dayKey);
                  const badgeText = isExpiredSlot
                    ? "Sub Ended"
                    : isAssigned
                      ? slot.assignment_scope === "date"
                        ? "Date"
                        : slot.assignment_scope === "week"
                          ? "Week"
                          : "Assigned"
                      : isDefault
                        ? "Default"
                        : "Rest";
                  return (
                    <Pressable
                      key={`${slot.day}-${slot.workout_date ?? ""}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Toggle ${slot.day}`}
                      disabled={isExpiredSlot}
                      onPress={() => {
                        if (assignScope === "dates" && slot.workout_date) {
                          toggleDate(slot.workout_date);
                        } else {
                          toggleDay(dayKey);
                        }
                      }}
                      style={[
                        styles.dayRowCard,
                        isAssigned
                          ? styles.dayRowAssigned
                          : isDefault
                            ? styles.dayRowDefault
                            : null,
                        isSelected && styles.dayRowSelected,
                        isExpiredSlot && { opacity: 0.5 },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ color: c.ink, fontSize: 13.5, fontWeight: "700" }}>
                          {`${slot.short_day}${slot.date_label ? ` ${slot.date_label}` : ""} · ${slot.workout_title}`}
                        </Text>
                        <Text style={styles.catalogMetaText}>
                          {isExpiredSlot
                            ? "Outside subscription"
                            : slot.is_rest_day
                              ? "Recovery Day"
                              : `${slot.duration_minutes} min • ${slot.focus}`}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.dayBadge,
                          isAssigned
                            ? styles.dayBadgeAssigned
                            : isDefault
                              ? styles.dayBadgeDefault
                              : styles.dayBadgeRest,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayBadgeText,
                            {
                              color: isExpiredSlot
                                ? "#FF3B30"
                                : isAssigned
                                  ? "#34C759"
                                  : isDefault
                                    ? "#007AFF"
                                    : c.textSecondary,
                            },
                          ]}
                        >
                          {badgeText}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {catalogWorkouts.length > 0 ? (
            <>
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>3. Workout Type</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {catalogWorkouts.map((wk) => {
                    const active = wk.key === selectedWorkoutKey;
                    return (
                      <Pressable
                        key={wk.key}
                        accessibilityRole="button"
                        accessibilityLabel={`Choose workout ${wk.title}`}
                        onPress={() => setSelectedWorkoutKey(wk.key)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{wk.title}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>4. Assignment Scope (Date / Week)</Text>
                <View style={styles.chipsRow}>
                  {(
                    [
                      ["dates", "Specific Date(s)"],
                      ["week", "Selected Week"],
                      ["recurring", "Every Week"],
                    ] as const
                  ).map(([mode, lbl]) => {
                    const active = assignScope === mode;
                    return (
                      <Pressable
                        key={mode}
                        accessibilityRole="button"
                        accessibilityLabel={`Assignment scope ${lbl}`}
                        onPress={() => {
                          setAssignScope(mode);
                          if (mode === "week" && memberSchedule) {
                            setRangeStartInput(memberSchedule.week_start);
                            setRangeEndInput(memberSchedule.week_end);
                          }
                        }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{lbl}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {assignScope === "dates" ? (
                <View style={{ gap: 6 }}>
                  <Text style={styles.fieldLabel}>5. Specific Calendar Dates</Text>
                  {upcomingValidDays.length > 0 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {upcomingValidDays.slice(0, 14).map((slot) => {
                        const active = selectedDates.includes(slot.workout_date);
                        return (
                          <Pressable
                            key={slot.workout_date}
                            accessibilityRole="button"
                            accessibilityLabel={`Select date ${slot.workout_date}`}
                            onPress={() => toggleDate(slot.workout_date)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {`${slot.short_day} ${slot.date_label}`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  ) : null}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <TextInput
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={c.textPlaceholder}
                      value={customDateInput}
                      onChangeText={setCustomDateInput}
                      style={[styles.formInput, { flex: 1, height: 38 }]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add specific workout date"
                      onPress={handleAddCustomDate}
                      style={styles.smallOutlineBtn}
                    >
                      <Text style={styles.smallOutlineBtnText}>+ Add</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
                  {assignScope === "week" ? (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.fieldLabel}>5. Week Date Range</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <TextInput
                          placeholder="Start YYYY-MM-DD"
                          placeholderTextColor={c.textPlaceholder}
                          value={rangeStartInput || (memberSchedule?.week_start ?? "")}
                          onChangeText={setRangeStartInput}
                          style={[styles.formInput, { flex: 1, height: 38 }]}
                        />
                        <TextInput
                          placeholder="End YYYY-MM-DD"
                          placeholderTextColor={c.textPlaceholder}
                          value={rangeEndInput || (memberSchedule?.week_end ?? "")}
                          onChangeText={setRangeEndInput}
                          style={[styles.formInput, { flex: 1, height: 38 }]}
                        />
                      </View>
                    </View>
                  ) : null}

                  <View style={{ gap: 6 }}>
                    <Text style={styles.fieldLabel}>
                      {assignScope === "week" ? "6. Days in Selected Week (Mon–Sun)" : "5. Days (Mon–Sun)"}
                    </Text>
                    <View style={styles.chipsRow}>
                      {ALL_WEEKDAYS.map((day) => {
                        const active = selectedDays.includes(day);
                        return (
                          <Pressable
                            key={day}
                            accessibilityRole="button"
                            accessibilityLabel={`Select day ${day}`}
                            onPress={() => toggleDay(day)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {day.slice(0, 3)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Assign Workout to Selected Days"
                disabled={!canSubmitAssign}
                onPress={handleAssignDayWise}
                style={[styles.assignCta, !canSubmitAssign && styles.assignCtaDisabled]}
              >
                <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                <Text style={styles.assignCtaText}>
                  {p.assignDayWiseMutation?.isPending
                    ? "Assigning..."
                    : assignScope === "dates"
                      ? "Assign Workout to Selected Dates"
                      : assignScope === "week"
                        ? "Assign Workout for Selected Week"
                        : "Assign Workout to Selected Days"}
                </Text>
              </Pressable>

              {catalogPrograms.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={styles.fieldLabel}>Or Assign Full Weekly Program</Text>
                  <View style={styles.chipsRow}>
                    {catalogPrograms.map((prog) => (
                      <Pressable
                        key={prog.program_key}
                        accessibilityRole="button"
                        accessibilityLabel={`Assign full program ${prog.name}`}
                        disabled={!p.selectedMemberId || Boolean(p.assignWeeklyProgramMutation?.isPending)}
                        onPress={() => handleAssignProgram(prog.program_key, prog.name)}
                        style={styles.smallOutlineBtn}
                      >
                        <Text style={styles.smallOutlineBtnText}>{prog.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

      {/* TAB 2: ALL 12 DEFAULT WORKOUTS */}
      {activeTab === "library" ? renderLibraryCards() : null}

      {/* SAVED ASSIGNED PLANS (Shown on Assigned tab, or always visible if no catalog loaded yet) */}
      {activeTab === "assigned" || (activeTab === "planner" && catalogWorkouts.length === 0) ? (
        <View style={[styles.savedPlansContainer, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.savedPlansKicker, { color: c.primary }]}>SAVED PLANS</Text>
          <Text style={[styles.savedPlansTitle, { color: c.ink }]}>Assigned Workout Routines</Text>

          <View style={[styles.searchBar, { backgroundColor: c.background, borderColor: c.border }]}>
            <Ionicons name="search" size={16} color={c.textSecondary} />
            <TextInput
              placeholder="Search plans or clients..."
              placeholderTextColor={c.textPlaceholder}
              value={search}
              onChangeText={setSearch}
              style={[styles.searchInput, { color: c.ink }]}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={16} color={c.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {filteredPlans.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: c.textSecondary }]}>
                No custom workout plans assigned yet — members automatically see their default weekly workouts.
              </Text>
            </View>
          ) : (
            filteredPlans.map((item) => {
              const dayLabel = extractPlanDayLabel(item);
              const exerciseCount = Array.isArray(item.sessions)
                ? item.sessions.reduce((acc, s) => {
                    const nested =
                      s && typeof s === "object" && Array.isArray((s as Record<string, unknown>).exercises)
                        ? ((s as Record<string, unknown>).exercises as unknown[]).length
                        : 0;
                    return acc + (nested > 0 ? nested : 1);
                  }, 0)
                : 0;
              return (
                <View
                  key={item.id}
                  style={[styles.planCard, { backgroundColor: c.background, borderColor: c.border }, isSmallPhone && { padding: 10 }]}
                >
                  <View style={[styles.planIconWrap, isSmallPhone && { width: 38, height: 38, borderRadius: 10, marginRight: 8 }]}>
                    <Ionicons name="barbell" size={isSmallPhone ? 18 : 22} color="#FFFFFF" />
                  </View>

                  <View style={styles.planInfo}>
                    <View style={styles.planTitleRow}>
                      <Text style={[styles.planTitle, { color: c.ink }]}>{item.title}</Text>
                      <View style={styles.planActiveBadge}>
                        <Text style={styles.planActiveBadgeText}>
                          {item.is_active ? "active" : "inactive"}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.planDescription, { color: c.textSecondary }]}>
                      {item.goal || item.title} · {item.level || "General"} · {exerciseCount} exercise{exerciseCount === 1 ? "" : "s"}
                      {dayLabel ? ` · ${dayLabel}` : ""}
                    </Text>

                    <View style={styles.planMetaRow}>
                      <Text style={[styles.planMetaLabel, { color: c.textSecondary }]}>Client: </Text>
                      <Text style={[styles.planMetaValue, { color: c.ink }]}>
                        {item.member_name || "Unassigned"}
                      </Text>
                      {item.trainer_name ? (
                        <>
                          <Text style={styles.planMetaDot}> • </Text>
                          <Text style={[styles.planMetaLabel, { color: c.textSecondary }]}>Trainer: </Text>
                          <Text style={[styles.planMetaValue, { color: c.ink }]}>{item.trainer_name}</Text>
                        </>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.planActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${item.title}`}
                      style={styles.editButton}
                      onPress={() => openEditForm(item)}
                    >
                      <Ionicons name="pencil-outline" size={15} color={c.ink} />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Deactivate ${item.title}`}
                      style={styles.deleteButton}
                      onPress={() => handleDeletePlan(item)}
                    >
                      <Ionicons name="trash-outline" size={15} color={c.primary} />
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

export function StatView({
  model,
}: {
  model: ReturnType<typeof useStatPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  const { styles, tone, icon, label, value, detail } = model.props;
  return (
    <View style={styles.statCard}>
      <View style={styles.statTop}>
        <View style={[styles.statIconWrap, { backgroundColor: `${tone}20` }]}>
          <Ionicons name={icon} size={16} color={tone} />
        </View>
        <View
          style={[
            styles.statBadge,
            { backgroundColor: `${tone}18`, borderColor: `${tone}33` },
          ]}
        >
          <Text style={[styles.statBadgeText, { color: tone }]}>{detail}</Text>
        </View>
      </View>
      <View>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{value}</Text>
      </View>
    </View>
  );
}
