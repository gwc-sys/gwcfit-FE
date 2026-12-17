import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { DailyAttendancePanel } from "../../../../components/dashboard/DailyAttendancePanel";
import {
  CalendarSvg,
  LogInSvg,
  LogOutSvg,
  UsersSvg,
} from "../../../../components/icons/PulseSvgIcons";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import type {
  useActivityItemPresentation,
  useAttendanceScreenPresentation,
  useReceptionStatCardPresentation,
} from "../../../../screens/saas/AttendanceScreen";
import { getApiErrorMessage } from "../../../../services/api/client";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { createStyles } from "../../styles/screens/saas/AttendanceScreen.styles";

function formatSourceLabel(source?: string | null, verificationMethod?: string | null): string {
  switch (verificationMethod) {
    case "nfc_hce_apdu":
      return "NFC Tap";
    case "qr_member_pass":
      return "Member QR";
    case "qr_gym_session":
      return "Session QR";
    case "legacy_daily_qr":
      return "Daily QR";
    case "legacy_member_qr":
      return "Legacy QR";
    case "manual_desk":
      return "Manual";
    case "member_self":
      return "Self Check-In";
    default:
      break;
  }
  switch (source) {
    case "nfc":
      return "NFC Tap";
    case "qr_code":
      return "QR Code";
    case "barcode":
      return "Barcode";
    case "offline_sync":
      return "Offline Sync";
    case "manual":
      return "Manual";
    default:
      return source || "Pass";
  }
}

export function AttendanceScreenView({
  model,
}: {
  model: ReturnType<typeof useAttendanceScreenPresentation>;
}): React.ReactNode {
  const isView2 = Boolean(model && model.kind !== "view1");
  const rawProps = isView2 ? (model as Extract<NonNullable<typeof model>, { kind: "view2" }>).props : null;
  const rawColors = rawProps?.colors;
  const styles = useMemo(() => (rawColors ? createStyles(rawColors) : null), [rawColors]);
  const insets = useSafeAreaInsets();

  const stats = rawProps?.statsQuery?.data;
  const ready = Boolean(rawProps?.statsQuery && !rawProps.statsQuery.isPending && !rawProps.statsQuery.error);
  const isRefreshing = Boolean(
    rawProps?.statsQuery?.isFetching ||
      rawProps?.membersQuery?.isFetching ||
      rawProps?.attendanceListQuery?.isFetching,
  );

  const [activeTab, setActiveTab] = useState<"pass" | "log">("pass");
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [recordsTab, setRecordsTab] = useState<"today" | "history">("today");
  const [recordsSearch, setRecordsSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const today = new Date();
  const dateFormatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(today);
  const shortDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(today);

  const allMembers = useMemo(
    () => rawProps?.membersQuery?.data ?? [],
    [rawProps?.membersQuery?.data],
  );
  const historyList = useMemo(
    () => rawProps?.attendanceListQuery?.data ?? [],
    [rawProps?.attendanceListQuery?.data],
  );
  const todayList = useMemo(
    () => stats?.checked_in_members ?? [],
    [stats?.checked_in_members],
  );

  const displayedRecords = useMemo(() => {
    const target = recordsTab === "today" ? todayList : historyList;
    if (!recordsSearch.trim()) return target;
    const q = recordsSearch.trim().toLowerCase();
    return target.filter(
      (r) =>
        (r.member_name || "").toLowerCase().includes(q) ||
        (r.trainer_name || "").toLowerCase().includes(q) ||
        (r.source || "").toLowerCase().includes(q) ||
        formatSourceLabel(r.source, r.verification_method).toLowerCase().includes(q),
    );
  }, [recordsTab, todayList, historyList, recordsSearch]);

  const totalPages = Math.max(1, Math.ceil(displayedRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedRecords.slice(start, start + pageSize);
  }, [displayedRecords, safePage]);

  if (!model) return null;
  if (model.kind === "view1") return <AccessDeniedScreen />;
  if (!styles) return null;
  const p = model.props;
  const c = p.colors;

  const dailyCap = stats?.daily_visit_limit ?? 4;
  const checkInsCount = stats?.total_check_ins ?? 0;
  const checkOutsCount = stats?.total_check_outs ?? 0;
  const insideNowCount = stats?.currently_checked_in ?? 0;
  const membersAtLimit = stats?.members_at_limit ?? 0;
  const rosterTarget = Math.max(allMembers.length, 1);
  const activityPercent = Math.min(
    100,
    Math.round((checkInsCount / rosterTarget) * 100),
  );
  const miniRingCircumference = 2 * Math.PI * 26;

  const refreshAll = () => {
    void p.statsQuery.refetch();
    void p.attendanceListQuery?.refetch();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={refreshAll}
          tintColor={c.primary}
        />
      }
    >
      {/* 1. Compact Header */}
      <View
        style={[
          styles.headerContainer,
          { paddingTop: Math.max(insets.top + 8, 14) },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text accessibilityRole="header" style={styles.title}>
              {p.isTrainer ? "Attendance" : "Gym Pass"}
            </Text>
            <View style={styles.liveMetaRow}>
              <View style={styles.liveDot} />
              <Text style={styles.subtitle}>
                {shortDate} • Live attendance sync
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {p.readersAndPolicy ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open attendance devices and policy"
                onPress={() => setShowPolicyModal(true)}
                style={styles.policyPillButton}
              >
                <Ionicons name="shield-checkmark-outline" size={16} color="#007AFF" />
                <Text style={styles.policyPillText}>
                  {p.canConfigureGym ? "Policy" : "Readers"}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh attendance data"
              onPress={refreshAll}
              style={styles.refreshCircleBtn}
            >
              <Ionicons name="refresh-outline" size={18} color={c.ink} />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Notice / Error Banners */}
      {p.notice || p.statsQuery.error || p.checkOutMutation?.error ? (
        <View style={styles.bannerWrap}>
          {p.notice ? <NoticeBanner message={p.notice} /> : null}
          {p.statsQuery.error ? (
            <NoticeBanner
              message={getApiErrorMessage(p.statsQuery.error)}
              tone="error"
            />
          ) : null}
          {p.checkOutMutation?.error ? (
            <NoticeBanner
              message={getApiErrorMessage(p.checkOutMutation.error)}
              tone="error"
            />
          ) : null}
        </View>
      ) : null}

      {/* 2. Single-Row Live Glance Card */}
      <View style={styles.glanceCard}>
        <View style={styles.glanceRow}>
          <View style={styles.glanceCell}>
            <Text style={[styles.glanceValue, { color: "#007AFF" }]}>
              {ready ? insideNowCount : "—"}
            </Text>
            <Text style={styles.glanceLabel} numberOfLines={1}>
              Inside Now
            </Text>
          </View>

          <View style={styles.glanceDivider} />

          <View style={styles.glanceCell}>
            <Text style={[styles.glanceValue, { color: "#E91E63" }]}>
              {ready ? checkInsCount : "—"}
            </Text>
            <Text style={styles.glanceLabel} numberOfLines={1}>
              Check-ins
            </Text>
          </View>

          <View style={styles.glanceDivider} />

          <View style={styles.glanceCell}>
            <Text style={[styles.glanceValue, { color: "#34C759" }]}>
              {ready ? checkOutsCount : "—"}
            </Text>
            <Text style={styles.glanceLabel} numberOfLines={1}>
              Check-outs
            </Text>
          </View>
        </View>

        <View style={styles.glanceFooter}>
          <Text style={styles.glanceFooterText}>
            Daily cap: {ready ? dailyCap : "—"} visits / member
          </Text>
          {membersAtLimit > 0 ? (
            <View style={styles.kpiCapBadge}>
              <Text style={styles.kpiCapBadgeText}>{membersAtLimit} at cap</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* 3. Clean 2-Tab Segmented Switcher (Pass & Scan | Log) */}
      <View style={styles.primaryTabsWrap}>
        <View style={styles.primaryTabBar} accessibilityRole="tablist">
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel="Pass and Scan"
            accessibilityState={{ selected: activeTab === "pass" }}
            onPress={() => setActiveTab("pass")}
            style={[
              styles.primaryTab,
              activeTab === "pass" && styles.primaryTabActive,
            ]}
          >
            <Ionicons
              name="qr-code-outline"
              size={16}
              color={activeTab === "pass" ? "#FFFFFF" : c.textSecondary}
            />
            <Text
              style={[
                styles.primaryTabText,
                activeTab === "pass" && styles.primaryTabTextActive,
              ]}
            >
              Pass & Scan
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityLabel="Attendance Log"
            accessibilityState={{ selected: activeTab === "log" }}
            onPress={() => setActiveTab("log")}
            style={[
              styles.primaryTab,
              activeTab === "log" && styles.primaryTabActive,
            ]}
          >
            <Ionicons
              name="list-outline"
              size={16}
              color={activeTab === "log" ? "#FFFFFF" : c.textSecondary}
            />
            <Text
              style={[
                styles.primaryTabText,
                activeTab === "log" && styles.primaryTabTextActive,
              ]}
            >
              Log ({todayList.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 4. Tab Content */}
      {activeTab === "pass" ? (
        <View style={styles.tabContent}>
          <DailyAttendancePanel
            nfcTerminal={p.nfcTerminal}
            readersAndPolicy={p.readersAndPolicy}
            canScanAttendance={p.canScanAttendance}
          />

          {/* Compact Daily Activity & Verification Methods Summary */}
          <View style={styles.activityPanel}>
            <View style={styles.activityRow}>
              <View style={styles.activityRingWrap}>
                <Svg width={72} height={72} viewBox="0 0 72 72">
                  <Circle
                    cx={36}
                    cy={36}
                    r={26}
                    stroke={c.disabledSurface}
                    strokeWidth={7}
                    fill="none"
                  />
                  <Circle
                    cx={36}
                    cy={36}
                    r={26}
                    stroke="#E91E63"
                    strokeWidth={7}
                    strokeDasharray={`${miniRingCircumference}`}
                    strokeDashoffset={`${miniRingCircumference * (1 - activityPercent / 100)}`}
                    strokeLinecap="round"
                    fill="none"
                    transform="rotate(-90 36 36)"
                  />
                </Svg>
                <View style={styles.activityRingInner}>
                  <Text style={styles.activityPercent}>{activityPercent}%</Text>
                </View>
              </View>

              <View style={styles.activityInfoBody}>
                <Text accessibilityRole="header" style={styles.activityTitle}>
                  Daily Turnout
                </Text>
                <Text style={styles.activitySubtitle}>
                  {ready
                    ? `${checkInsCount} check-in${checkInsCount === 1 ? "" : "s"} across ${rosterTarget} active member${rosterTarget === 1 ? "" : "s"} today.`
                    : "Loading attendance turnout…"}
                </Text>
              </View>
            </View>

            {p.methodBreakdownQuery?.data ? (
              <View style={styles.methodChipsRow}>
                <View style={styles.methodChipNfc}>
                  <Text style={styles.methodChipNfcText}>
                    NFC (30d): {p.methodBreakdownQuery.data.nfc}
                  </Text>
                </View>
                <View style={styles.methodChipQr}>
                  <Text style={styles.methodChipQrText}>
                    QR (30d): {p.methodBreakdownQuery.data.qr_code}
                  </Text>
                </View>
                {p.methodBreakdownQuery.data.manual > 0 ? (
                  <View style={styles.methodChipManual}>
                    <Text style={styles.methodChipManualText}>
                      Manual: {p.methodBreakdownQuery.data.manual}
                    </Text>
                  </View>
                ) : null}
                {p.methodBreakdownQuery.data.rejected_attempts > 0 ? (
                  <View style={styles.methodChipDenied}>
                    <Text style={styles.methodChipDeniedText}>
                      Denied: {p.methodBreakdownQuery.data.rejected_attempts}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.tabContent}>
          <View style={styles.recordsSection}>
            <View style={styles.recordsHeaderRow}>
              <Text accessibilityRole="header" style={styles.recordsTitle}>
                Attendance Log
              </Text>

              <View style={styles.historyFilterTabs} accessibilityRole="tablist">
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: recordsTab === "today" }}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                  style={[
                    styles.filterTab,
                    recordsTab === "today" && styles.filterTabActive,
                  ]}
                  onPress={() => {
                    setRecordsTab("today");
                    setPage(1);
                  }}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      recordsTab === "today" && styles.filterTabTextActive,
                    ]}
                  >
                    Today ({todayList.length})
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: recordsTab === "history" }}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                  style={[
                    styles.filterTab,
                    recordsTab === "history" && styles.filterTabActive,
                  ]}
                  onPress={() => {
                    setRecordsTab("history");
                    setPage(1);
                  }}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      recordsTab === "history" && styles.filterTabTextActive,
                    ]}
                  >
                    History ({historyList.length})
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.searchContainer}>
              <Ionicons name="search" size={17} color={c.textSecondary} />
              <TextInput
                placeholder="Search by member, trainer, or method..."
                placeholderTextColor={c.textPlaceholder}
                value={recordsSearch}
                onChangeText={(value) => {
                  setRecordsSearch(value);
                  setPage(1);
                }}
                style={styles.searchInput}
              />
              {recordsSearch.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear log search"
                  onPress={() => {
                    setRecordsSearch("");
                    setPage(1);
                  }}
                >
                  <Ionicons name="close-circle" size={17} color={c.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            {displayedRecords.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="qr-code-outline" size={28} color={c.textSecondary} />
                <Text style={styles.emptyTitle}>
                  {recordsTab === "today"
                    ? `No check-ins yet for ${dateFormatted}`
                    : "No attendance records found"}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {historyList.length > 0 && recordsTab === "today"
                    ? `${historyList.length} previous visit${historyList.length === 1 ? "" : "s"} available under History.`
                    : "Members check in using QR or NFC Tap from Pass & Scan."}
                </Text>
                {historyList.length > 0 && recordsTab !== "history" ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.emptyHistoryButton}
                    onPress={() => {
                      setRecordsTab("history");
                      setPage(1);
                    }}
                  >
                    <Text style={styles.emptyHistoryText}>
                      View History ({historyList.length})
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View>
                {paginatedRecords.map((item) => {
                  const formattedTime = new Date(item.check_in_at).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  });
                  const formattedDate = new Date(item.check_in_at).toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                  });
                  const outTime = item.check_out_at
                    ? new Date(item.check_out_at).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : null;
                  const isCheckedOut = Boolean(item.check_out_at);
                  const methodIcon =
                    item.source === "nfc"
                      ? "wifi-outline"
                      : item.source === "qr_code"
                        ? "qr-code-outline"
                        : item.source === "barcode"
                          ? "barcode-outline"
                          : "person-outline";
                  const methodColor = item.source === "nfc" ? "#007AFF" : "#E91E63";

                  return (
                    <View key={item.id} style={styles.logCard}>
                      <View style={styles.logTopRow}>
                        <View style={styles.logIconBox}>
                          <Ionicons name={methodIcon} size={16} color={methodColor} />
                        </View>
                        <Text style={styles.logMemberName} numberOfLines={1}>
                          {item.member_name || "Member Visit"}
                        </Text>
                        <View
                          style={
                            isCheckedOut ? styles.checkedOutBadge : styles.checkedInBadge
                          }
                        >
                          <Text
                            style={
                              isCheckedOut ? styles.checkedOutText : styles.checkedInText
                            }
                          >
                            {isCheckedOut ? "Checked out" : "Inside"}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.logMetaRow}>
                        <Ionicons name="time-outline" size={13} color={c.textSecondary} />
                        <Text style={styles.logMetaText}>
                          {formatSourceLabel(item.source, item.verification_method)} •{" "}
                          {formattedDate}, {formattedTime}
                          {outTime ? ` → ${outTime}` : ""}
                        </Text>
                      </View>

                      <Text style={styles.logSubMeta}>
                        {item.gym_name ? `Gym: ${item.gym_name} • ` : ""}Trainer:{" "}
                        {item.trainer_name || "Unassigned"}
                      </Text>

                      <View style={styles.logActionsRow}>
                        {!isCheckedOut ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Check out ${item.member_name || "member"}`}
                            disabled={p.checkOutMutation?.isPending}
                            style={styles.iconActionBtn}
                            onPress={() => {
                              p.checkOutMutation?.mutate(item.id, {
                                onError: (err: unknown) => {
                                  Alert.alert(
                                    "Check-out unavailable",
                                    getApiErrorMessage(err),
                                  );
                                },
                              });
                            }}
                          >
                            <Ionicons name="log-out-outline" size={16} color="#34C759" />
                            <Text style={[styles.iconActionText, { color: "#34C759" }]}>
                              Check out
                            </Text>
                          </Pressable>
                        ) : null}

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete attendance for ${item.member_name || "member"}`}
                          style={styles.iconActionBtn}
                          onPress={() => {
                            Alert.alert(
                              "Remove Attendance Entry",
                              `Remove this check-in record for ${item.member_name || "this member"}? This cannot be undone.`,
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "Remove",
                                  style: "destructive",
                                  onPress: () => {
                                    p.deleteAttendanceMutation?.mutate(item.id);
                                  },
                                },
                              ],
                            );
                          }}
                        >
                          <Ionicons name="trash-outline" size={16} color="#FF3B30" />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {displayedRecords.length > pageSize ? (
              <View style={styles.paginationRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={safePage <= 1}
                  style={[
                    styles.pageButton,
                    safePage <= 1 && styles.pageButtonDisabled,
                  ]}
                  onPress={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <Text style={styles.pageButtonText}>Previous</Text>
                </Pressable>

                <Text style={styles.pageIndicator}>
                  Page {safePage} of {totalPages}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  disabled={safePage >= totalPages}
                  style={[
                    styles.pageButton,
                    safePage >= totalPages && styles.pageButtonDisabled,
                  ]}
                  onPress={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                >
                  <Text style={styles.pageButtonText}>Next</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {/* Owner / Staff Reader Devices & Gym Attendance Policy Modal */}
      {p.readersAndPolicy ? (
        <Modal
          visible={showPolicyModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowPolicyModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View accessibilityViewIsModal style={styles.modalContent}>
              <View style={styles.sheetGrabber} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {p.canConfigureGym ? "Devices & Attendance Policy" : "Reader Devices"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close devices and policy modal"
                  style={styles.modalCloseBtn}
                  onPress={() => setShowPolicyModal(false)}
                >
                  <Ionicons name="close" size={18} color={c.ink} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Register this phone as reception reader"
                  disabled={p.readersAndPolicy.isMutatingReader}
                  onPress={() => {
                    void p.readersAndPolicy
                      .registerThisReader()
                      .then((dev) =>
                        Alert.alert(
                          "Reader Registered",
                          dev.status === "active"
                            ? `"${dev.device_label}" is authorized to read attendance.`
                            : `"${dev.device_label}" is registered and awaiting Gym Owner approval.`,
                        ),
                      )
                      .catch((err: unknown) =>
                        Alert.alert("Registration Failed", getApiErrorMessage(err)),
                      );
                  }}
                  style={styles.registerDeviceBtn}
                >
                  <Ionicons name="phone-portrait-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.registerDeviceBtnText}>
                    {p.readersAndPolicy.isMutatingReader
                      ? "Registering…"
                      : "Register This Device as Reader"}
                  </Text>
                </Pressable>

                <Text style={styles.sheetSectionHeading}>
                  Registered Reader Phones ({p.readersAndPolicy.readers.length})
                </Text>
                {p.readersAndPolicy.readers.length === 0 ? (
                  <Text style={styles.sheetMutedCopy}>
                    No reception reader devices registered yet.
                  </Text>
                ) : (
                  p.readersAndPolicy.readers.map((reader) => (
                    <View key={reader.id} style={styles.readerCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.readerLabel}>{reader.device_label}</Text>
                        <Text style={styles.readerMeta}>
                          {`${reader.platform.toUpperCase()} • ${
                            reader.supports_nfc_reader ? "NFC + QR" : "QR"
                          } • ${reader.status.toUpperCase()}`}
                        </Text>
                      </View>
                      {p.canConfigureGym && reader.status !== "active" ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void p.readersAndPolicy.authorizeReader(reader.id)}
                          style={styles.approveBtn}
                        >
                          <Text style={styles.approveBtnText}>Approve</Text>
                        </Pressable>
                      ) : null}
                      {p.canConfigureGym && reader.status !== "revoked" ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            Alert.alert(
                              "Revoke Reader Device",
                              `Revoke "${reader.device_label}"? It will no longer verify NFC or QR check-ins.`,
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "Revoke",
                                  style: "destructive",
                                  onPress: () =>
                                    void p.readersAndPolicy.revokeReader(reader.id),
                                },
                              ],
                            );
                          }}
                          style={styles.revokeBtn}
                        >
                          <Text style={styles.revokeBtnText}>Revoke</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))
                )}

                {p.canConfigureGym && p.readersAndPolicy.policy ? (
                  <View style={styles.policyDividerSection}>
                    <Text style={styles.sheetSectionHeading}>
                      Gym Attendance Security Policy
                    </Text>
                    {(
                      [
                        ["nfc_enabled", "Enable NFC Tap Attendance"],
                        ["qr_enabled", "Enable Dynamic Opaque QR"],
                        ["require_authorized_reader", "Require Approved Reader Phone"],
                        ["notify_member_on_checkin", "Notify Member on Check-in"],
                        ["notify_staff_on_checkin", "Notify Staff on Check-in"],
                        ["allow_legacy_daily_qr", "Allow Legacy 24h Static QR"],
                        ["allow_member_self_checkin", "Allow Member Self Check-in"],
                      ] as const
                    ).map(([field, label]) => (
                      <View key={field} style={styles.policySwitchRow}>
                        <Text style={styles.policyLabel}>{label}</Text>
                        <Switch
                          value={Boolean(p.readersAndPolicy.policy?.[field])}
                          disabled={p.readersAndPolicy.isUpdatingPolicy}
                          trackColor={{ false: c.disabledSurface, true: "#E91E63" }}
                          thumbColor="#FFFFFF"
                          onValueChange={(nextVal) =>
                            void p.readersAndPolicy.updatePolicy({ [field]: nextVal })
                          }
                        />
                      </View>
                    ))}

                    <View style={styles.stepperRow}>
                      <Text style={styles.policyLabel}>
                        QR Token TTL ({p.readersAndPolicy.policy.qr_ttl_seconds}s)
                      </Text>
                      <View style={styles.stepperGroup}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            void p.readersAndPolicy.updatePolicy({
                              qr_ttl_seconds: Math.max(
                                15,
                                (p.readersAndPolicy.policy?.qr_ttl_seconds ?? 45) - 15,
                              ),
                            })
                          }
                          style={styles.stepperBtn}
                        >
                          <Text style={styles.stepperBtnText}>-15s</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            void p.readersAndPolicy.updatePolicy({
                              qr_ttl_seconds: Math.min(
                                120,
                                (p.readersAndPolicy.policy?.qr_ttl_seconds ?? 45) + 15,
                              ),
                            })
                          }
                          style={styles.stepperBtn}
                        >
                          <Text style={styles.stepperBtnText}>+15s</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.stepperRow}>
                      <Text style={styles.policyLabel}>
                        NFC Challenge TTL ({p.readersAndPolicy.policy.nfc_challenge_ttl_seconds}s)
                      </Text>
                      <View style={styles.stepperGroup}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            void p.readersAndPolicy.updatePolicy({
                              nfc_challenge_ttl_seconds: Math.max(
                                15,
                                (p.readersAndPolicy.policy?.nfc_challenge_ttl_seconds ?? 30) - 5,
                              ),
                            })
                          }
                          style={styles.stepperBtn}
                        >
                          <Text style={styles.stepperBtnText}>-5s</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            void p.readersAndPolicy.updatePolicy({
                              nfc_challenge_ttl_seconds: Math.min(
                                60,
                                (p.readersAndPolicy.policy?.nfc_challenge_ttl_seconds ?? 30) + 5,
                              ),
                            })
                          }
                          style={styles.stepperBtn}
                        >
                          <Text style={styles.stepperBtnText}>+5s</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </ScrollView>
  );
}

export function ReceptionStatCardView({
  model,
}: {
  model: ReturnType<typeof useReceptionStatCardPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { dashboardStyles, tone, icon, title, value, detail } = model.props;
      const numericRatio =
        value > 0 ? Math.min(100, Math.max(12, value * 10)) : 0;
      return (
        <View style={dashboardStyles.statCard}>
          <View style={dashboardStyles.statTop}>
            <View
              style={[
                dashboardStyles.statIcon,
                { backgroundColor: `${tone}20` },
              ]}
            >
              <Ionicons name={icon} size={18} color={tone} />
            </View>
            <Text style={dashboardStyles.statLabel} numberOfLines={1}>
              {title}
            </Text>
          </View>
          <Text style={dashboardStyles.statValue}>{value}</Text>
          <Text style={dashboardStyles.statDetail}>{detail}</Text>
          <View style={dashboardStyles.sparkline}>
            <View
              style={[
                dashboardStyles.sparklineFill,
                { backgroundColor: tone, width: `${numericRatio}%` },
              ]}
            />
          </View>
        </View>
      );
    }
  }
}

export function ActivityItemView({
  model,
}: {
  model: ReturnType<typeof useActivityItemPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles: actStyles, tone, icon, label, value } = model.props;
      return (
        <View style={actStyles.activityItem}>
          <View
            style={[actStyles.activityIcon, { backgroundColor: `${tone}20` }]}
          >
            {icon === "log-in-outline" ? (
              <LogInSvg size={15} color={tone} />
            ) : icon === "log-out-outline" ? (
              <LogOutSvg size={15} color={tone} />
            ) : icon === "people-outline" ? (
              <UsersSvg size={15} color={tone} />
            ) : (
              <CalendarSvg size={15} color={tone} />
            )}
          </View>
          <Text style={actStyles.activityItemLabel} numberOfLines={1}>
            {label}
          </Text>
          <Text style={actStyles.activityItemValue}>{value}</Text>
        </View>
      );
    }
  }
}
