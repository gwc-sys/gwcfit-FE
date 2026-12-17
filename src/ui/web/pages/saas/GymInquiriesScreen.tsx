import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Screen } from "../../components/Screen";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type { ThemeColors } from "../../theme/theme";
import type { MemberInquiry } from "../../../../types/saas";
import {
  buildDirectShareUrls,
  openDirectShareUrl,
} from "../../../../utils/invitationLinkCache";

const goalLabel = (value?: string | null) =>
  (value || "general_fitness")
    .split("_")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function getOnboardingBadge(item: MemberInquiry): {
  label: string;
  sublabel: string;
  color: string;
  bg: string;
  icon: keyof typeof Ionicons.glyphMap;
} {
  if (item.member_joined || item.onboarding_stage === "joined") {
    return {
      label: "Member Joined",
      sublabel: "Confirmed joined in gym roster",
      color: "#34C759",
      bg: "rgba(52,199,89,0.14)",
      icon: "checkmark-circle",
    };
  }
  if (item.onboarding_stage === "claim_pending" || item.claim_status === "pending_review") {
    return {
      label: "Claim Pending Review",
      sublabel: "Member submitted claim — review in Member Claims",
      color: "#007AFF",
      bg: "rgba(0,122,255,0.14)",
      icon: "time",
    };
  }
  if (item.onboarding_stage === "claim_clarification" || item.claim_status === "clarification_requested") {
    return {
      label: "Clarification Requested",
      sublabel: "Waiting for member clarification in Member Claims",
      color: "#E91E63",
      bg: "rgba(233,30,99,0.14)",
      icon: "help-circle",
    };
  }
  if (item.onboarding_stage === "claim_rejected" || item.claim_status === "rejected") {
    return {
      label: "Claim Rejected",
      sublabel: "Claim rejected in Member Claims",
      color: "#FF3B30",
      bg: "rgba(255,59,48,0.14)",
      icon: "close-circle",
    };
  }
  if (item.invitation_sent || item.onboarding_stage === "invitation_sent") {
    const expired = item.invitation_status === "expired";
    return {
      label: expired ? "Invitation Expired" : "Invitation Sent",
      sublabel: expired
        ? "Join link expired — send a fresh invitation"
        : "Join link sent — waiting for member to join",
      color: expired ? "#FF3B30" : "#007AFF",
      bg: expired ? "rgba(255,59,48,0.14)" : "rgba(0,122,255,0.14)",
      icon: expired ? "alert-circle" : "paper-plane",
    };
  }
  return {
    label: "Not Invited Yet",
    sublabel: "No join link has been sent to this lead yet",
    color: "#8E8E93",
    bg: "rgba(142,142,147,0.14)",
    icon: "mail-outline",
  };
}

export function GymInquiriesScreenView({ model }: any) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation<any>();
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    full_name: "",
    phone: "",
    email: "",
    primary_goal: "general_fitness",
    message: "",
  });

  if (!model?.props?.hasPermission) return <AccessDeniedScreen />;
  const {
    inquiries,
    visible,
    totals,
    filter,
    setFilter,
    search,
    setSearch,
    goal,
    setGoal,
    sort,
    setSort,
    update,
    create,
    selectedInquiry,
    setSelectedInquiryId,
    sendDirectInvite,
    lastSentInvite,
    clearLastSentInvite,
    openInvitationsForInquiry,
    openMemberClaimsForInquiry,
  } = model.props;

  const copyText = async (key: string, value: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const tabData = [
    ["all", "All Inquiries", totals.all],
    ["new", "New Leads", totals.new],
    ["contacted", "Follow-up Scheduled", totals.contacted],
    ["invited", "Invitation Sent", totals.invited ?? 0],
    ["joined", "Joined", totals.joined ?? 0],
    ["closed", "Lost / Archived", totals.closed],
  ] as const;

  const submit = () =>
    create.mutate(draft, {
      onSuccess: () => {
        setCreateOpen(false);
        setDraft({
          full_name: "",
          phone: "",
          email: "",
          primary_goal: "general_fitness",
          message: "",
        });
      },
    });

  // Dedicated Inquiry Detail Window / Page when an inquiry user is clicked
  if (selectedInquiry) {
    const item: MemberInquiry = selectedInquiry;
    const badge = getOnboardingBadge(item);
    const directResult = lastSentInvite?.inquiryId === item.id ? lastSentInvite : null;
    const hasClaimsActivity = Boolean(
      item.invitation_sent || item.claim_id || item.member_joined || directResult,
    );
    const step1Done = true;
    const step2Done = Boolean(item.invitation_sent || item.member_joined || directResult);
    const step3Done = Boolean(item.member_joined);

    return (
      <Screen scroll noPadding contentContainerStyle={styles.screen}>
        <View style={styles.detailTopBar}>
          <Pressable
            accessibilityRole="button"
            style={styles.backBtn}
            onPress={() => {
              clearLastSentInvite?.();
              setSelectedInquiryId(null);
            }}
          >
            <Ionicons name="arrow-back" size={16} color={colors.ink} />
            <Text style={styles.backBtnText}>Back to Inquiries</Text>
          </Pressable>
          <View style={[styles.onboardingPill, { backgroundColor: badge.bg }]}>
            <Ionicons name={badge.icon} size={14} color={badge.color} />
            <Text style={[styles.onboardingPillText, { color: badge.color }]}>{badge.label}</Text>
          </View>
        </View>

        <View style={styles.detailHeroCard}>
          <View style={styles.detailHeroLeft}>
            <View style={styles.detailAvatar}>
              <Text style={styles.detailAvatarText}>{initials(item.full_name)}</Text>
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.detailName}>{item.full_name}</Text>
              <Text style={styles.detailMeta}>
                {item.phone || "No mobile number"} • {item.email || "No email address"} •{" "}
                {item.source === "website" ? "Website Inquiry Form" : "Manual inquiry"}
              </Text>
              <View style={styles.detailMetaPills}>
                <View style={styles.goal}>
                  <Text style={styles.goalCardText}>{goalLabel(item.primary_goal)}</Text>
                </View>
                <View
                  style={[
                    styles.status,
                    item.status === "closed" && styles.statusClosed,
                    item.status === "contacted" && styles.statusContacted,
                  ]}
                >
                  <Text style={styles.statusText}>
                    {item.status === "new"
                      ? "New Inquiry"
                      : item.status === "contacted"
                        ? "Follow-up Scheduled"
                        : "Lost / Dropped"}
                  </Text>
                </View>
                <Text style={styles.date}>
                  Logged on:{" "}
                  {new Date(item.created_at).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </Text>
              </View>
            </View>
          </View>

          {item.message ? (
            <View style={styles.note}>
              <Text style={styles.noteText}>“ {item.message} ”</Text>
            </View>
          ) : null}
        </View>

        {/* Live Invitation & Member Join Status Panel */}
        <View style={styles.detailSectionCard}>
          <View style={styles.detailSectionHeader}>
            <View>
              <Text style={styles.detailSectionKicker}>ONBOARDING & JOIN STATUS</Text>
              <Text style={styles.detailSectionTitle}>{badge.label}</Text>
              <Text style={styles.detailSectionSub}>{badge.sublabel}</Text>
            </View>
            {hasClaimsActivity ? (
              <Pressable
                accessibilityRole="button"
                style={styles.claimsJumpBtn}
                onPress={() => openMemberClaimsForInquiry(item)}
              >
                <Ionicons name="shield-checkmark-outline" size={16} color="#007AFF" />
                <Text style={styles.claimsJumpBtnText}>
                  {item.member_joined ? "View Joined Record in Member Claims" : "Check Status in Member Claims"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* 3-Step Visual Progress */}
          <View style={styles.trackerRow}>
            <View style={[styles.trackerStep, step1Done && styles.trackerStepDone]}>
              <Ionicons name="checkmark-circle" size={18} color="#34C759" />
              <View style={{ flex: 1 }}>
                <Text style={styles.trackerStepTitle}>1. Inquiry Logged</Text>
                <Text style={styles.trackerStepMeta}>
                  {new Date(item.created_at).toLocaleDateString("en-IN")}
                </Text>
              </View>
            </View>
            <View style={[styles.trackerStep, step2Done && styles.trackerStepDone]}>
              <Ionicons
                name={step2Done ? "checkmark-circle" : "ellipse-outline"}
                size={18}
                color={step2Done ? "#34C759" : colors.textSecondary}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.trackerStepTitle}>2. Member Invitation Sent</Text>
                <Text style={styles.trackerStepMeta}>
                  {step2Done
                    ? item.invitation_sent_at
                      ? `Sent ${new Date(item.invitation_sent_at).toLocaleDateString("en-IN")} (${item.invitation_status || "active"})`
                      : "Active invitation ready"
                    : "Pending invite"}
                </Text>
              </View>
            </View>
            <View style={[styles.trackerStep, step3Done && styles.trackerStepDone]}>
              <Ionicons
                name={step3Done ? "checkmark-circle" : "ellipse-outline"}
                size={18}
                color={step3Done ? "#34C759" : colors.textSecondary}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.trackerStepTitle}>3. Member Joined</Text>
                <Text style={styles.trackerStepMeta}>
                  {step3Done
                    ? item.member_joined_at
                      ? `Joined ${new Date(item.member_joined_at).toLocaleDateString("en-IN")}`
                      : "Active member"
                    : item.claim_status
                      ? `Claim: ${item.claim_status.replace(/_/g, " ")}`
                      : "Not joined yet"}
                </Text>
              </View>
            </View>
          </View>

          {/* Primary Join Link Actions */}
          <View style={styles.detailActionGrid}>
            <Pressable
              accessibilityRole="button"
              style={styles.sendInviteRedirectBtn}
              onPress={() => openInvitationsForInquiry(item)}
            >
              <Ionicons name="paper-plane-outline" size={17} color="#FFFFFF" />
              <Text style={styles.sendInviteRedirectText}>
                Open Invitations (Auto-Fill Name & Mobile)
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={!item.phone || sendDirectInvite.isPending}
              style={[
                styles.quickSendBtn,
                (!item.phone || sendDirectInvite.isPending) && { opacity: 0.55 },
              ]}
              onPress={() => sendDirectInvite.mutate(item)}
            >
              <Ionicons name="flash-outline" size={16} color="#E91E63" />
              <Text style={styles.quickSendBtnText}>
                {sendDirectInvite.isPending
                  ? "Generating Join Link…"
                  : item.invitation_sent
                    ? "Generate Fresh Join Link Now"
                    : "Send Join Link Directly"}
              </Text>
            </Pressable>
          </View>

          {sendDirectInvite.error ? (
            <Text style={styles.error}>{getApiErrorMessage(sendDirectInvite.error)}</Text>
          ) : null}

          {directResult ? (
            <View style={styles.directInviteBox}>
              <Text style={styles.directInviteKicker}>
                MEMBER INVITATION CREATED — LIVE ON MEMBER CLAIMS & INQUIRIES
              </Text>
              <Text selectable style={styles.directInviteCode}>
                {directResult.token}
              </Text>
              <Text selectable style={styles.directInviteLink}>
                {directResult.inviteUrl}
              </Text>
              <View style={styles.directInviteActions}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.inlineChip}
                  onPress={() => void copyText("direct-code", directResult.token)}
                >
                  <Ionicons name="copy-outline" size={14} color={colors.ink} />
                  <Text style={styles.inlineChipText}>
                    {copiedKey === "direct-code" ? "Code Copied" : "Copy Code"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={styles.inlineChip}
                  onPress={() => void copyText("direct-link", directResult.inviteUrl)}
                >
                  <Ionicons name="link-outline" size={14} color="#007AFF" />
                  <Text style={[styles.inlineChipText, { color: "#007AFF" }]}>
                    {copiedKey === "direct-link" ? "Link Copied" : "Copy Link"}
                  </Text>
                </Pressable>
                {(() => {
                  const urls = buildDirectShareUrls({
                    gymName: "PulseFit Gym",
                    code: directResult.token,
                    shareUrl: directResult.inviteUrl,
                  });
                  return (
                    <>
                      <Pressable
                        accessibilityRole="link"
                        style={styles.inlineChip}
                        onPress={() => void openDirectShareUrl(urls.whatsapp, Linking?.openURL)}
                      >
                        <Ionicons name="logo-whatsapp" size={14} color="#34C759" />
                        <Text style={[styles.inlineChipText, { color: "#34C759" }]}>WhatsApp</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="link"
                        style={styles.inlineChip}
                        onPress={() => void openDirectShareUrl(urls.gmail, Linking?.openURL)}
                      >
                        <Ionicons name="mail-outline" size={14} color="#E91E63" />
                        <Text style={[styles.inlineChipText, { color: "#E91E63" }]}>Gmail</Text>
                      </Pressable>
                    </>
                  );
                })()}
                <Pressable
                  accessibilityRole="button"
                  style={[styles.inlineChip, { borderColor: "#007AFF" }]}
                  onPress={() => openMemberClaimsForInquiry(item)}
                >
                  <Ionicons name="open-outline" size={14} color="#007AFF" />
                  <Text style={[styles.inlineChipText, { color: "#007AFF" }]}>
                    Open Member Claims
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Secondary CRM Actions */}
          <View style={styles.detailFooterActions}>
            <Pressable
              style={styles.follow}
              onPress={() => update.mutate({ id: item.id, payload: { status: "contacted" } })}
            >
              <Ionicons name="call" size={15} color="#E91E63" />
              <Text style={styles.followText}>Log Follow-up</Text>
            </Pressable>
            <Pressable style={styles.convert} onPress={() => navigation.navigate("AddMember")}>
              <Ionicons name="person-add" size={16} color="#FFFFFF" />
              <Text style={styles.convertText}>Convert Member</Text>
            </Pressable>
            <Pressable
              style={styles.trash}
              onPress={() => {
                update.mutate({ id: item.id, payload: { status: "closed" } });
                setSelectedInquiryId(null);
              }}
            >
              <Ionicons name="trash-outline" size={17} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll noPadding contentContainerStyle={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Gym Inquiries & Lead Conversion CRM</Text>
          <Text style={styles.subtitle}>
            Click any inquiry to send a join link, track invitations, and check whether the member has joined.
          </Text>
        </View>
        <Pressable style={styles.logButton} onPress={() => setCreateOpen(true)}>
          <Ionicons name="person-add" size={18} color="#FFFFFF" />
          <Text style={styles.logButtonText}>Log New Inquiry</Text>
        </Pressable>
      </View>

      <View style={styles.metrics}>
        <Metric styles={styles} label="Total Inquiries" value={totals.all} icon="people" tone="#007AFF" caption="All recorded leads" />
        <Metric styles={styles} label="Active Follow-ups" value={totals.contacted} icon="call" tone="#E91E63" caption="Contacted leads" />
        <Metric styles={styles} label="Invitations Sent" value={totals.invited ?? 0} icon="paper-plane" tone="#007AFF" caption="Waiting to join" />
        <Metric styles={styles} label="Converted Members" value={totals.joined ?? 0} icon="checkmark-circle" tone="#34C759" caption="Joined active members" />
        <Metric styles={styles} label="Lost / Dropped" value={totals.closed} icon="person-remove" tone="#FF3B30" caption="Archived inquiries" />
      </View>

      <View style={styles.filterPanel}>
        <View style={styles.tabRow}>
          {tabData.map(([key, label, count]) => (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              style={[styles.tab, filter === key && styles.tabActive]}
            >
              <Text style={[styles.tabText, filter === key && styles.tabTextActive]}>
                {label} <Text style={[styles.count, filter === key && styles.countActive]}>{count}</Text>
              </Text>
            </Pressable>
          ))}
          <View style={styles.search}>
            <Ionicons name="search" color={colors.textSecondary} size={17} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search name, phone, email, notes…"
              placeholderTextColor={colors.textPlaceholder}
              style={styles.searchInput}
            />
          </View>
        </View>
        <View style={styles.filterRow}>
          <Picker
            styles={styles}
            label="FITNESS GOAL"
            value={goal}
            setValue={setGoal}
            options={[
              ["all", "All Goals & Programs"],
              ["weight_loss", "Weight Loss"],
              ["muscle_gain", "Muscle Gain"],
              ["general_fitness", "General Fitness"],
              ["strength_training", "Strength Training"],
            ]}
          />
          <Picker
            styles={styles}
            label="SORT BY"
            value={sort}
            setValue={setSort}
            options={[
              ["newest", "Newest Inquiry First"],
              ["oldest", "Oldest Inquiry First"],
              ["name", "Name A–Z"],
            ]}
          />
          <Pressable
            style={styles.reset}
            onPress={() => {
              setFilter("all");
              setGoal("all");
              setSort("newest");
              setSearch("");
            }}
          >
            <Ionicons name="refresh" color={colors.textSecondary} size={17} />
            <Text style={styles.resetText}>Reset Filters</Text>
          </Pressable>
        </View>
      </View>

      {inquiries.isLoading ? <Text style={styles.loading}>Loading inquiries…</Text> : null}
      {inquiries.error ? (
        <Text style={styles.error}>Unable to load inquiries. Pull down to try again.</Text>
      ) : null}
      {!inquiries.isLoading && !visible.length ? (
        <View style={styles.empty}>
          <Ionicons name="chatbox-ellipses-outline" size={34} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>No inquiries found</Text>
          <Text style={styles.emptyCopy}>
            Website and manually logged gym inquiries will appear here.
          </Text>
        </View>
      ) : (
        visible.map((item: MemberInquiry) => (
          <InquiryCard
            key={item.id}
            styles={styles}
            colors={colors}
            item={item}
            onOpenDetail={() => {
              clearLastSentInvite?.();
              setSelectedInquiryId(item.id);
            }}
            onSendInvite={() => openInvitationsForInquiry(item)}
            onCheckClaims={() => openMemberClaimsForInquiry(item)}
            onContact={() => update.mutate({ id: item.id, payload: { status: "contacted" } })}
            onArchive={() => update.mutate({ id: item.id, payload: { status: "closed" } })}
            onConvert={() => navigation.navigate("AddMember")}
          />
        ))
      )}

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Log new inquiry</Text>
            <Text style={styles.modalCopy}>
              Add a walk-in, phone, or referral lead to this gym.
            </Text>
            {(
              [
                ["full_name", "Full name"],
                ["phone", "Mobile number"],
                ["email", "Email address"],
                ["message", "Notes"],
              ] as const
            ).map(([field, label]) => (
              <View key={field}>
                <Text style={styles.fieldLabel}>{label}</Text>
                <TextInput
                  value={(draft as any)[field]}
                  onChangeText={(value) => setDraft((old) => ({ ...old, [field]: value }))}
                  style={styles.input}
                  placeholderTextColor={colors.textPlaceholder}
                />
              </View>
            ))}
            <Text style={styles.fieldLabel}>Primary goal</Text>
            <View style={styles.goalRow}>
              {["general_fitness", "weight_loss", "muscle_gain", "strength_training"].map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setDraft((old) => ({ ...old, primary_goal: item }))}
                  style={[
                    styles.goalButton,
                    draft.primary_goal === item && styles.goalButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.goalText,
                      draft.primary_goal === item && styles.goalTextActive,
                    ]}
                  >
                    {goalLabel(item)}
                  </Text>
                </Pressable>
              ))}
            </View>
            {create.error ? <Text style={styles.error}>Could not save this inquiry.</Text> : null}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setCreateOpen(false)} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={!draft.full_name || create.isPending}
                onPress={submit}
                style={styles.logButton}
              >
                <Text style={styles.logButtonText}>
                  {create.isPending ? "Saving…" : "Save Inquiry"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Metric({ styles, label, value, icon, tone, caption }: any) {
  return (
    <View style={[styles.metric, { borderColor: `${tone}55` }]}>
      <View style={[styles.metricIcon, { backgroundColor: `${tone}22` }]}>
        <Ionicons name={icon} size={21} color={tone} />
      </View>
      <Text style={[styles.metricLabel, { color: tone }]}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={[styles.metricCaption, { color: tone }]}>{caption}</Text>
    </View>
  );
}

function Picker({ styles, label, value, setValue, options }: any) {
  return (
    <View style={styles.picker}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <View style={styles.optionRow}>
        {options.map(([key, text]: string[]) => (
          <Pressable
            key={key}
            onPress={() => setValue(key)}
            style={[styles.option, value === key && styles.optionActive]}
          >
            <Text style={[styles.optionText, value === key && styles.optionTextActive]}>
              {text}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function InquiryCard({
  styles,
  colors,
  item,
  onOpenDetail,
  onSendInvite,
  onCheckClaims,
  onContact,
  onArchive,
  onConvert,
}: any) {
  const status =
    item.status === "new"
      ? "New Inquiry"
      : item.status === "contacted"
        ? "Follow-up Scheduled"
        : "Lost / Dropped";
  const badge = getOnboardingBadge(item);
  const showOnboardingBadge = Boolean(
    item.member_joined || item.invitation_sent || item.claim_status,
  );

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open details for ${item.full_name}`}
        onPress={onOpenDetail}
        style={styles.cardClickableArea}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(item.full_name)}</Text>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardTop}>
            <Text style={styles.name}>{item.full_name}</Text>
            <View
              style={[
                styles.status,
                item.status === "closed" && styles.statusClosed,
                item.status === "contacted" && styles.statusContacted,
              ]}
            >
              <Text style={styles.statusText}>{status}</Text>
            </View>
            <View style={styles.goal}>
              <Text style={styles.goalCardText}>{goalLabel(item.primary_goal)}</Text>
            </View>
            {showOnboardingBadge ? (
              <View style={[styles.onboardingPill, { backgroundColor: badge.bg }]}>
                <Ionicons name={badge.icon} size={13} color={badge.color} />
                <Text style={[styles.onboardingPillText, { color: badge.color }]}>
                  {badge.label}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.contact}>
            {item.phone || "No mobile number"} • {item.email || "No email address"} •{" "}
            {item.source === "website" ? "Website Inquiry Form" : "Manual inquiry"}
          </Text>
          {item.message ? (
            <View style={styles.note}>
              <Text style={styles.noteText}>“ {item.message} ”</Text>
              <Text style={styles.date}>
                Logged on:{" "}
                {new Date(item.created_at).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </Text>
            </View>
          ) : (
            <Text style={styles.date}>
              Logged on:{" "}
              {new Date(item.created_at).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </Text>
          )}
        </View>
      </Pressable>
      <View style={styles.cardActions}>
        {showOnboardingBadge ? (
          <Pressable style={styles.claimsPillBtn} onPress={onCheckClaims}>
            <Ionicons name="shield-checkmark-outline" size={15} color="#007AFF" />
            <Text style={styles.claimsPillBtnText}>
              {item.member_joined ? "Joined · Member Claims" : "Check Member Claims"}
            </Text>
          </Pressable>
        ) : (
          <Pressable style={styles.sendInvitePillBtn} onPress={onSendInvite}>
            <Ionicons name="paper-plane-outline" size={15} color="#E91E63" />
            <Text style={styles.sendInvitePillBtnText}>Send Join Link</Text>
          </Pressable>
        )}
        <Pressable style={styles.follow} onPress={onContact}>
          <Ionicons name="call" size={15} color="#E91E63" />
          <Text style={styles.followText}>Log Follow-up</Text>
        </Pressable>
        <Pressable style={styles.convert} onPress={onConvert}>
          <Ionicons name="person-add" size={16} color="#FFFFFF" />
          <Text style={styles.convertText}>Convert Member</Text>
        </Pressable>
        <Pressable style={styles.trash} onPress={onArchive}>
          <Ionicons name="trash-outline" size={17} color={colors.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    screen: { padding: 38, gap: 30, backgroundColor: colors.background, minHeight: "100%" as any },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 20,
      borderBottomWidth: 1,
      borderColor: colors.border,
      paddingBottom: 23,
    },
    title: { color: colors.ink, fontSize: 30, fontWeight: "800", letterSpacing: -1 },
    subtitle: { color: colors.textSecondary, fontSize: 14, marginTop: 5 },
    logButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      minHeight: 46,
      paddingHorizontal: 20,
      borderRadius: 14,
      backgroundColor: colors.primary,
    },
    logButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
    metrics: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
    metric: {
      flexGrow: 1,
      flexBasis: 190,
      minHeight: 170,
      borderWidth: 1,
      borderRadius: 20,
      padding: 25,
      backgroundColor: colors.surface,
    },
    metricIcon: {
      position: "absolute",
      right: 22,
      top: 25,
      width: 40,
      height: 40,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    metricLabel: { fontSize: 13, fontWeight: "700" },
    metricValue: { color: colors.ink, fontSize: 40, fontWeight: "800", marginTop: 25 },
    metricCaption: { fontSize: 12, fontWeight: "700", marginTop: 4 },
    filterPanel: {
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      backgroundColor: colors.surface,
      gap: 19,
    },
    tabRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 9 },
    tab: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12 },
    tabActive: { backgroundColor: colors.primary },
    tabText: { color: colors.textSecondary, fontWeight: "700", fontSize: 13 },
    tabTextActive: { color: "#FFFFFF" },
    count: { color: colors.primary },
    countActive: { color: "#FFFFFF" },
    search: {
      marginLeft: "auto",
      minWidth: 300,
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      minHeight: 45,
      paddingHorizontal: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    searchInput: { flex: 1, color: colors.ink, fontSize: 13, outlineStyle: "none" as any },
    filterRow: {
      flexDirection: "row",
      gap: 20,
      alignItems: "flex-end",
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingTop: 17,
    },
    picker: { flex: 1, gap: 7 },
    pickerLabel: { color: colors.textSecondary, fontSize: 10, fontWeight: "800" },
    optionRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    option: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    optionText: { color: colors.textSecondary, fontSize: 11 },
    optionTextActive: { color: colors.primary, fontWeight: "700" },
    reset: {
      minHeight: 42,
      paddingHorizontal: 17,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    resetText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
    card: {
      flexDirection: "row",
      gap: 20,
      padding: 25,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    avatar: {
      width: 60,
      height: 60,
      borderRadius: 18,
      backgroundColor: colors.primarySoft,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { color: colors.primary, fontSize: 19, fontWeight: "800" },
    cardBody: { flex: 1, gap: 8 },
    cardTop: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 },
    name: { color: colors.ink, fontSize: 19, fontWeight: "800" },
    status: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 15,
      backgroundColor: colors.infoSoft,
      borderWidth: 1,
      borderColor: "rgba(0, 122, 255, 0.35)",
    },
    statusContacted: {
      backgroundColor: colors.primarySoft,
      borderColor: "rgba(233, 30, 99, 0.35)",
    },
    statusClosed: {
      backgroundColor: colors.dangerSoft,
      borderColor: "rgba(255, 59, 48, 0.35)",
    },
    statusText: { color: colors.ink, fontSize: 12, fontWeight: "800" },
    goal: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 15,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    goalCardText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
    contact: { color: colors.textSecondary, fontSize: 12 },
    note: {
      maxWidth: 580,
      padding: 12,
      gap: 7,
      borderRadius: 13,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    noteText: { color: colors.ink, fontSize: 13 },
    date: { color: colors.textSecondary, fontSize: 11 },
    cardActions: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "center",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: 9,
    },
    timeline: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 13,
      minHeight: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    timelineText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
    follow: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 13,
      minHeight: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "rgba(233, 30, 99, 0.35)",
      backgroundColor: colors.primarySoft,
    },
    followText: { color: colors.primary, fontSize: 12, fontWeight: "800" },
    convert: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 13,
      minHeight: 40,
      borderRadius: 12,
      backgroundColor: colors.success,
    },
    convertText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
    trash: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    loading: { color: colors.textSecondary, textAlign: "center" },
    error: { color: colors.danger, marginTop: 4 },
    empty: {
      alignItems: "center",
      padding: 55,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: "800" },
    emptyCopy: { color: colors.textSecondary, fontSize: 13 },
    backdrop: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 25,
      backgroundColor: isDark ? "rgba(0,0,0,0.75)" : "rgba(0,0,0,0.45)",
    },
    modal: {
      width: "100%",
      maxWidth: 540,
      gap: 14,
      padding: 25,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { color: colors.ink, fontSize: 22, fontWeight: "800" },
    modalCopy: { color: colors.textSecondary, marginTop: -8 },
    fieldLabel: { color: colors.ink, fontSize: 12, fontWeight: "700", marginBottom: 6 },
    input: {
      minHeight: 43,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      color: colors.ink,
      paddingHorizontal: 12,
    },
    goalRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
    goalButton: {
      padding: 9,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    goalButtonActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    goalText: { color: colors.textSecondary, fontSize: 11 },
    goalTextActive: { color: colors.primary, fontWeight: "700" },
    modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 5 },
    cancel: { justifyContent: "center", paddingHorizontal: 18, minHeight: 45 },
    cancelText: { color: colors.textSecondary, fontWeight: "700" },
    cardClickableArea: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      minWidth: 260,
    },
    onboardingPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    onboardingPillText: {
      fontSize: 12,
      fontWeight: "700",
    },
    sendInvitePillBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: "rgba(233,30,99,0.4)",
      backgroundColor: "rgba(233,30,99,0.12)",
    },
    sendInvitePillBtnText: {
      color: "#E91E63",
      fontSize: 12,
      fontWeight: "700",
    },
    claimsPillBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: "rgba(0,122,255,0.4)",
      backgroundColor: "rgba(0,122,255,0.12)",
    },
    claimsPillBtnText: {
      color: "#007AFF",
      fontSize: 12,
      fontWeight: "700",
    },
    detailTopBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 12,
    },
    backBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    backBtnText: {
      color: colors.ink,
      fontSize: 13,
      fontWeight: "700",
    },
    detailHeroCard: {
      padding: 24,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      gap: 16,
    },
    detailHeroLeft: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 18,
      flexWrap: "wrap",
    },
    detailAvatar: {
      width: 60,
      height: 60,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(233,30,99,0.14)",
    },
    detailAvatarText: {
      color: "#E91E63",
      fontSize: 20,
      fontWeight: "800",
    },
    detailName: {
      color: colors.ink,
      fontSize: 24,
      fontWeight: "800",
    },
    detailMeta: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    detailMetaPills: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 10,
      marginTop: 4,
    },
    detailSectionCard: {
      padding: 24,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      gap: 18,
    },
    detailSectionHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 12,
    },
    detailSectionKicker: {
      color: "#E91E63",
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.8,
    },
    detailSectionTitle: {
      color: colors.ink,
      fontSize: 20,
      fontWeight: "800",
      marginTop: 2,
    },
    detailSectionSub: {
      color: colors.textSecondary,
      fontSize: 13,
      marginTop: 2,
    },
    claimsJumpBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "rgba(0,122,255,0.4)",
      backgroundColor: "rgba(0,122,255,0.12)",
    },
    claimsJumpBtnText: {
      color: "#007AFF",
      fontSize: 13,
      fontWeight: "700",
    },
    trackerRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    trackerStep: {
      flexGrow: 1,
      flexBasis: 200,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    trackerStepDone: {
      borderColor: "rgba(52,199,89,0.4)",
      backgroundColor: "rgba(52,199,89,0.08)",
    },
    trackerStepTitle: {
      color: colors.ink,
      fontSize: 13,
      fontWeight: "700",
    },
    trackerStepMeta: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    detailActionGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    sendInviteRedirectBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      minHeight: 46,
      paddingHorizontal: 20,
      borderRadius: 13,
      backgroundColor: "#E91E63",
    },
    sendInviteRedirectText: {
      color: "#FFFFFF",
      fontSize: 13,
      fontWeight: "800",
    },
    quickSendBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      minHeight: 46,
      paddingHorizontal: 18,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: "rgba(233,30,99,0.45)",
      backgroundColor: "rgba(233,30,99,0.1)",
    },
    quickSendBtnText: {
      color: "#E91E63",
      fontSize: 13,
      fontWeight: "800",
    },
    directInviteBox: {
      padding: 16,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: "rgba(233,30,99,0.35)",
      backgroundColor: isDark ? "rgba(233,30,99,0.08)" : "rgba(233,30,99,0.05)",
      gap: 8,
    },
    directInviteKicker: {
      color: "#E91E63",
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.7,
    },
    directInviteCode: {
      color: colors.ink,
      fontSize: 15,
      fontWeight: "800",
    },
    directInviteLink: {
      color: "#007AFF",
      fontSize: 13,
    },
    directInviteActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 4,
    },
    inlineChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    inlineChipText: {
      color: colors.ink,
      fontSize: 12,
      fontWeight: "700",
    },
    detailFooterActions: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 10,
      paddingTop: 12,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
  });
