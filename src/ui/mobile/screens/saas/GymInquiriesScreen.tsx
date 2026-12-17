import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type { MemberInquiry } from "../../../../types/saas";
import { DataState } from "../../components/DataState";
import { Pressable } from "../../components/NativePressable";
import { Screen } from "../../components/Screen";
import { ScreenHeader } from "../../components/ScreenHeader";
import { StatusBadge } from "../../components/StatusBadge";
import { getMobileGlassTokens, radius, semanticTypography } from "../../theme/theme";

function onboardingMeta(item: MemberInquiry): {
  label: string;
  tone: "success" | "info" | "danger" | "neutral";
  accent: string;
} {
  if (item.member_joined || item.onboarding_stage === "joined") {
    return { label: "Joined", tone: "success", accent: "#34C759" };
  }
  if (item.claim_status === "pending_review") {
    return { label: "Claim Pending", tone: "info", accent: "#007AFF" };
  }
  if (item.claim_status === "clarification_requested") {
    return { label: "Clarification", tone: "info", accent: "#E91E63" };
  }
  if (item.claim_status === "rejected") {
    return { label: "Claim Rejected", tone: "danger", accent: "#FF3B30" };
  }
  if (item.invitation_sent) {
    return {
      label: item.invitation_status === "expired" ? "Invite Expired" : "Invitation Sent",
      tone: item.invitation_status === "expired" ? "danger" : "info",
      accent: item.invitation_status === "expired" ? "#FF3B30" : "#007AFF",
    };
  }
  return { label: "Not Invited", tone: "neutral", accent: "#007AFF" };
}

export function GymInquiriesScreenView({ model }: any) {
  const { colors, isDark } = useAppTheme();
  const glass = getMobileGlassTokens(isDark);
  const {
    inquiries,
    visible,
    selectedInquiry,
    setSelectedInquiryId,
    sendDirectInvite,
    lastSentInvite,
    clearLastSentInvite,
    openInvitationsForInquiry,
    openMemberClaimsForInquiry,
  } = model.props;

  if (selectedInquiry) {
    const item: MemberInquiry = selectedInquiry;
    const ob = onboardingMeta(item);
    const directResult = lastSentInvite?.inquiryId === item.id ? lastSentInvite : null;
    const hasClaimsActivity = Boolean(
      item.invitation_sent || item.claim_id || item.member_joined || directResult,
    );

    return (
      <Screen scroll>
        <View style={styles.container}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              clearLastSentInvite?.();
              setSelectedInquiryId(null);
            }}
            style={[
              styles.backBtn,
              { backgroundColor: colors.surface, borderColor: glass.hairline },
            ]}
          >
            <Ionicons name="arrow-back" size={16} color={colors.ink} />
            <Text style={[styles.backText, { color: colors.ink }]}>Back to Inquiries</Text>
          </Pressable>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: glass.hairline },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.detailTitle, { color: colors.ink }]} numberOfLines={2}>
                {item.full_name}
              </Text>
              <StatusBadge label={ob.label} tone={ob.tone} />
            </View>
            <Text style={[styles.meta, { color: glass.textSecondary }]}>
              {item.phone || "No mobile number"} • {item.email || "No email"}
            </Text>
            {item.message ? (
              <Text style={[styles.noteText, { color: colors.ink }]}>“{item.message}”</Text>
            ) : null}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: glass.hairline },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Join Link & Member Status
            </Text>
            <Text style={[styles.meta, { color: glass.textSecondary }]}>
              {item.member_joined
                ? "This inquiry user has joined your gym as a member."
                : item.invitation_sent
                  ? "An invitation has been sent. Open Member Claims to share the code or check join status."
                  : "Send a join link by opening Invitations with their name and mobile number auto-filled."}
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => openInvitationsForInquiry(item)}
              style={[styles.primaryBtn, { backgroundColor: "#E91E63" }]}
            >
              <Ionicons name="paper-plane-outline" size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Send Join Link (Auto-Fill Invitations)</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={!item.phone || sendDirectInvite?.isPending}
              onPress={() => sendDirectInvite?.mutate(item)}
              style={[
                styles.secondaryBtn,
                {
                  borderColor: "#E91E63",
                  opacity: !item.phone || sendDirectInvite?.isPending ? 0.5 : 1,
                },
              ]}
            >
              <Ionicons name="flash-outline" size={15} color="#E91E63" />
              <Text style={[styles.secondaryBtnText, { color: "#E91E63" }]}>
                {sendDirectInvite?.isPending ? "Generating Join Link…" : "Send Join Link Directly"}
              </Text>
            </Pressable>

            {sendDirectInvite?.error ? (
              <Text style={{ color: "#FF3B30", fontSize: 12, fontWeight: "600" }}>
                {getApiErrorMessage(sendDirectInvite.error)}
              </Text>
            ) : null}

            {directResult ? (
              <View style={[styles.inviteBox, { borderColor: "#E91E63" }]}>
                <Text style={{ color: "#E91E63", fontSize: 11, fontWeight: "800" }}>
                  INVITATION CREATED
                </Text>
                <Text selectable style={{ color: colors.ink, fontSize: 13, fontWeight: "700" }}>
                  {directResult.token}
                </Text>
                <Text selectable style={{ color: "#007AFF", fontSize: 12 }}>
                  {directResult.inviteUrl}
                </Text>
              </View>
            ) : null}

            {hasClaimsActivity ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => openMemberClaimsForInquiry(item)}
                style={[styles.secondaryBtn, { borderColor: "#007AFF" }]}
              >
                <Ionicons name="shield-checkmark-outline" size={16} color="#007AFF" />
                <Text style={[styles.secondaryBtnText, { color: "#007AFF" }]}>
                  {item.member_joined ? "View Joined Member in Claims" : "Check Status in Member Claims"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <View style={styles.container}>
        <ScreenHeader
          title="Gym Inquiries"
          subtitle="Tap an inquiry to send a join link or check whether the member joined."
        />

        <DataState
          loading={Boolean(inquiries?.isLoading)}
          empty={!inquiries?.isLoading && (!visible || visible.length === 0)}
          emptyTitle="No inquiries yet"
          emptyMessage="New leads submitted on your public gym website will appear here."
        />

        {!inquiries?.isLoading &&
          (visible ?? []).map((item: MemberInquiry) => {
            const status = String(item.status || "new").toLowerCase();
            const tone =
              status === "closed" ? "danger" : status === "contacted" ? "info" : "neutral";
            const ob = onboardingMeta(item);
            const showOb = Boolean(item.member_joined || item.invitation_sent || item.claim_status);

            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`Open inquiry for ${item.full_name}`}
                onPress={() => {
                  clearLastSentInvite?.();
                  setSelectedInquiryId(item.id);
                }}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: glass.hairline,
                  },
                ]}
              >
                <View style={styles.cardHeader}>
                  <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>
                    {item.full_name}
                  </Text>
                  <StatusBadge label={showOb ? ob.label : item.status || "New"} tone={showOb ? ob.tone : tone} />
                </View>
                <Text style={[styles.meta, { color: glass.textSecondary }]}>
                  {item.phone || item.email || "No contact details"}
                </Text>
              </Pressable>
            );
          })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  card: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    gap: 8,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  name: {
    ...semanticTypography.cardHeading,
    flex: 1,
  },
  detailTitle: {
    fontSize: 20,
    fontWeight: "800",
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  meta: {
    ...semanticTypography.secondaryText,
  },
  noteText: {
    fontSize: 13,
    fontStyle: "italic",
  },
  backBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  backText: {
    fontSize: 13,
    fontWeight: "700",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  inviteBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
});
