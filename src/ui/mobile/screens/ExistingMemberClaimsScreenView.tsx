import { useState } from "react";
import type * as React from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";

import { Pressable } from "../components/NativePressable";
import { NoticeBanner } from "../components/NoticeBanner";
import { Screen } from "../components/Screen";
import { StatusBadge } from "../../../components/StatusBadge";
import {
  buildDirectShareUrls,
  copyTextToClipboard,
  openDirectShareUrl,
} from "../../../utils/invitationLinkCache";
import type { ExistingMemberClaim } from "../../../services/api/existingMemberOnboarding";
import type {
  ShareableMemberInviteItem,
  useExistingMemberClaimsScreenPresentation,
} from "../../../screens/saas/ExistingMemberClaimsScreen";

export function ExistingMemberClaimsScreenView({
  model,
}: {
  model: ReturnType<typeof useExistingMemberClaimsScreenPresentation>;
}): React.JSX.Element {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const {
    styles,
    colors,
    gymDisplayName,
    filter,
    setFilter,
    search,
    setSearch,
    claims,
    claimsQuery,
    invitationsQuery,
    stats,
    shareableInvitations,
    totalShareableInvitations,
    resolveClaimInvite,
    reissueInvitation,
    activeModal,
    approveDraft,
    setApproveDraft,
    clarificationText,
    setClarificationText,
    rejectionText,
    setRejectionText,
    plans,
    openApproveModal,
    openClarifyModal,
    openRejectModal,
    closeModal,
    confirmApprove,
    confirmClarify,
    confirmReject,
    reviewMutation,
    notice,
    noticeTone,
    goBackToInvitations,
  } = model.props;

  const gymName = gymDisplayName || "ZD Fitness";

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } else {
      void Share.share({ message: text });
    }
  };

  const handleShare = (code: string, url: string, recipientName?: string | null) => {
    const greeting = recipientName ? `Hi ${recipientName}, you're` : "You're";
    void Share.share({
      message: `${greeting} invited to join ${gymName} on PulseFit!\nInvitation Code: ${code}\nJoin Link: ${url}`,
    });
  };

  const renderInvitationCodeBox = (params: {
    keyPrefix: string;
    invitationId: string;
    recipientLabel?: string | null;
    phone?: string | null;
    email?: string | null;
    code: string | null;
    shareUrl: string | null;
    isLiveToken: boolean;
    referenceCode: string;
  }) => {
    const codeCopyKey = `${params.keyPrefix}-code`;
    const linkCopyKey = `${params.keyPrefix}-link`;
    const directLinks =
      params.isLiveToken && params.code && params.shareUrl
        ? buildDirectShareUrls({
            gymName,
            code: params.code,
            shareUrl: params.shareUrl,
            recipientName: params.recipientLabel,
            phone: params.phone,
            email: params.email,
          })
        : null;

    return (
      <View key={params.keyPrefix} style={styles.inviteCodeBox}>
        <Text style={styles.inviteCodeKicker}>INVITATION CODE & SHAREABLE LINK</Text>
        {params.recipientLabel ? (
          <Text style={styles.inviteRecipientText}>{params.recipientLabel}</Text>
        ) : null}
        <Text selectable style={styles.inviteCodeValue}>
          {params.code ?? params.referenceCode}
        </Text>

        {params.isLiveToken && params.code && params.shareUrl && directLinks ? (
          <>
            <Text selectable style={styles.inviteLinkValue}>
              {params.shareUrl}
            </Text>
            <View style={styles.inviteActionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy Code"
                onPress={() => void handleCopy(codeCopyKey, params.code!)}
                style={[
                  styles.inviteActionPill,
                  copiedKey === codeCopyKey && styles.inviteActionPillSuccess,
                ]}
              >
                <Ionicons
                  name={copiedKey === codeCopyKey ? "checkmark-outline" : "copy-outline"}
                  size={13}
                  color={copiedKey === codeCopyKey ? "#34C759" : colors.ink}
                />
                <Text
                  style={[
                    styles.inviteActionPillText,
                    copiedKey === codeCopyKey && styles.inviteActionPillTextSuccess,
                  ]}
                >
                  {copiedKey === codeCopyKey ? "Copied" : "Copy Code"}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy Link"
                onPress={() => void handleCopy(linkCopyKey, params.shareUrl!)}
                style={[
                  styles.inviteActionPill,
                  styles.inviteActionPillBlue,
                  copiedKey === linkCopyKey && styles.inviteActionPillSuccess,
                ]}
              >
                <Ionicons
                  name={copiedKey === linkCopyKey ? "checkmark-outline" : "link-outline"}
                  size={13}
                  color={copiedKey === linkCopyKey ? "#34C759" : "#007AFF"}
                />
                <Text
                  style={[
                    styles.inviteActionPillText,
                    styles.inviteActionPillTextBlue,
                    copiedKey === linkCopyKey && styles.inviteActionPillTextSuccess,
                  ]}
                >
                  {copiedKey === linkCopyKey ? "Copied" : "Copy Link"}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share"
                onPress={() => handleShare(params.code!, params.shareUrl!, params.recipientLabel)}
                style={styles.inviteActionPill}
              >
                <Ionicons name="share-social-outline" size={13} color={colors.ink} />
                <Text style={styles.inviteActionPillText}>Share</Text>
              </Pressable>
            </View>

            <View style={styles.inviteShareChannelsRow}>
              <Text style={styles.inviteShareLabel}>Share directly:</Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Share on WhatsApp"
                onPress={() => void openDirectShareUrl(directLinks.whatsapp, Linking?.openURL)}
                style={[styles.inviteActionPill, styles.inviteActionPillWhatsApp]}
              >
                <Ionicons name="logo-whatsapp" size={13} color="#34C759" />
                <Text style={[styles.inviteActionPillText, styles.inviteActionPillTextSuccess]}>
                  WhatsApp
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Share via Gmail"
                onPress={() => void openDirectShareUrl(directLinks.gmail, Linking?.openURL)}
                style={[styles.inviteActionPill, styles.inviteActionPillGmail]}
              >
                <Ionicons name="mail-outline" size={13} color="#FF3B30" />
                <Text style={[styles.inviteActionPillText, styles.inviteActionPillTextGmail]}>
                  Gmail
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Share on Telegram"
                onPress={() => void openDirectShareUrl(directLinks.telegram, Linking?.openURL)}
                style={[styles.inviteActionPill, styles.inviteActionPillBlue]}
              >
                <Ionicons name="paper-plane-outline" size={13} color="#007AFF" />
                <Text style={[styles.inviteActionPillText, styles.inviteActionPillTextBlue]}>
                  Telegram
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Share via SMS"
                onPress={() => void openDirectShareUrl(directLinks.sms, Linking?.openURL)}
                style={styles.inviteActionPill}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.ink} />
                <Text style={styles.inviteActionPillText}>SMS</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.inviteActionRow}>
            <Pressable
              accessibilityRole="button"
              disabled={reissueInvitation?.isPending}
              onPress={() => reissueInvitation?.mutate(params.invitationId)}
              style={[styles.inviteActionPill, styles.inviteActionPillPink]}
            >
              <Ionicons name="refresh-outline" size={13} color="#FFFFFF" />
              <Text style={[styles.inviteActionPillText, styles.inviteActionPillTextPink]}>
                {reissueInvitation?.isPending ? "Generating..." : "Generate Fresh Code & Link"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  const renderClaimCard = (item: ExistingMemberClaim) => {
    const isPending = item.status === "pending_review";
    const isClarification = item.status === "clarification_requested";
    const isApproved = item.status === "approved";
    const isRejected = item.status === "rejected";

    const badgeTone = isApproved ? "success" : isRejected ? "danger" : isClarification ? "warning" : "info";
    const statusLabel =
      item.status === "pending_review"
        ? "Pending Review"
        : item.status === "clarification_requested"
        ? "Clarification Needed"
        : item.status === "approved"
        ? "Approved"
        : "Rejected";

    return (
      <View key={item.id} style={styles.claimCard}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.memberName}>{item.claimed_name}</Text>
            <Text style={styles.memberContact}>
              {item.claimed_phone} {item.claimed_email ? `• ${item.claimed_email}` : ""}
            </Text>
          </View>
          <StatusBadge label={statusLabel} tone={badgeTone} />
        </View>

        <View style={styles.detailGrid}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Membership Plan</Text>
            <Text style={styles.detailValue}>
              {item.verified_plan_name || item.membership_plan_name || "General"}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Amount Paid</Text>
            <Text style={styles.detailValue}>
              {item.currency} {((item.verified_amount_cents ?? item.amount_paid_cents) / 100).toFixed(2)}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Joined Date</Text>
            <Text style={styles.detailValue}>
              {item.verified_join_date || item.original_join_date}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Expiry Date</Text>
            <Text style={styles.detailValue}>
              {item.verified_expiry_date || item.claimed_expiry_date}
            </Text>
          </View>
        </View>

        <View style={styles.proofCard}>
          <View style={styles.proofBadge}>
            <Ionicons
              name={item.has_receipt ? "receipt-outline" : "alert-circle-outline"}
              size={18}
              color={item.has_receipt ? "#34C759" : "#007AFF"}
            />
            <Text style={styles.proofText}>
              {item.has_receipt
                ? "Payment receipt attached"
                : "No receipt provided — Verify against gym's offline records"}
            </Text>
          </View>
          {item.member_notes ? (
            <Text style={[styles.detailValue, { marginTop: 6, fontWeight: "normal", fontStyle: "italic" }]}>
              "{item.member_notes}"
            </Text>
          ) : null}
        </View>

        {item.clarification_notes ? (
          <View style={styles.clarificationBox}>
            <Text style={styles.detailLabel}>Owner Clarification Request</Text>
            <Text style={styles.clarificationText}>{item.clarification_notes}</Text>
          </View>
        ) : null}

        {item.rejection_reason ? (
          <View style={styles.rejectionBox}>
            <Text style={styles.detailLabel}>Rejection Reason</Text>
            <Text style={styles.clarificationText}>{item.rejection_reason}</Text>
          </View>
        ) : null}

        {resolveClaimInvite
          ? (() => {
              const claimInvite = resolveClaimInvite(item);
              if (!claimInvite) return null;
              return renderInvitationCodeBox({
                keyPrefix: `mob-claim-invite-${item.id}`,
                invitationId: claimInvite.invitationId,
                recipientLabel: `${item.claimed_name} • ${item.claimed_phone}`,
                phone: item.claimed_phone,
                email: item.claimed_email,
                code: claimInvite.code,
                shareUrl: claimInvite.shareUrl,
                isLiveToken: claimInvite.isLiveToken,
                referenceCode: claimInvite.referenceCode,
              });
            })()
          : null}

        {isPending || isClarification ? (
          <View style={styles.cardActions}>
            <Pressable
              accessibilityRole="button"
              style={[styles.actionBtn, styles.btnApprove]}
              onPress={() => openApproveModal(item)}
            >
              <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
              <Text style={styles.btnTextApprove}>Approve</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.actionBtn, styles.btnClarify]}
              onPress={() => openClarifyModal(item)}
            >
              <Ionicons name="help-circle-outline" size={16} color={colors.ink} />
              <Text style={styles.btnTextSecondary}>Clarify</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.actionBtn, styles.btnReject]}
              onPress={() => openRejectModal(item)}
            >
              <Ionicons name="close-circle-outline" size={16} color="#FF3B30" />
              <Text style={[styles.btnTextSecondary, { color: "#FF3B30" }]}>Reject</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Screen
      scroll
      keyboard
      contentContainerStyle={styles.screen}
      refreshControl={
        <RefreshControl
          refreshing={claimsQuery.isFetching}
          onRefresh={() => void claimsQuery.refetch()}
          tintColor="#E91E63"
        />
      }
    >
      <View style={styles.topActionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Invitations"
          onPress={goBackToInvitations}
          style={styles.backPill}
        >
          <Ionicons name="chevron-back" size={16} color={colors.ink} />
          <Text style={styles.backPillText}>Invitations</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh claims"
          onPress={() => void claimsQuery.refetch()}
          style={styles.backPill}
        >
          <Ionicons name="refresh-outline" size={15} color={colors.ink} />
          <Text style={styles.backPillText}>Refresh</Text>
        </Pressable>
      </View>

      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Member Claims</Text>
          <Text style={styles.subtitle}>
            Review and verify onboarding claims submitted by existing gym members.
          </Text>
        </View>
      </View>

      {notice ? <NoticeBanner tone={noticeTone ?? "success"} message={notice} /> : null}

      <View style={styles.statsRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setFilter("pending_review")}
          style={[styles.statCard, filter === "pending_review" && styles.statCardActive]}
        >
          <Text style={[styles.statValue, { color: "#E91E63" }]}>{stats.pending}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setFilter("clarification_requested")}
          style={[styles.statCard, filter === "clarification_requested" && styles.statCardActive]}
        >
          <Text style={[styles.statValue, { color: "#007AFF" }]}>{stats.clarification}</Text>
          <Text style={styles.statLabel}>Clarify</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setFilter("approved")}
          style={[styles.statCard, filter === "approved" && styles.statCardActive]}
        >
          <Text style={[styles.statValue, { color: "#34C759" }]}>{stats.approved}</Text>
          <Text style={styles.statLabel}>Approved</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setFilter("rejected")}
          style={[styles.statCard, filter === "rejected" && styles.statCardActive]}
        >
          <Text style={[styles.statValue, { color: "#FF3B30" }]}>{stats.rejected}</Text>
          <Text style={styles.statLabel}>Rejected</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.filterBar} accessibilityRole="tablist">
          {(
            [
              "pending_review",
              "clarification_requested",
              "approved",
              "rejected",
              "all",
              "invitation_codes",
            ] as const
          ).map((tab) => {
            const active = filter === tab;
            const label =
              tab === "pending_review"
                ? "Pending"
                : tab === "clarification_requested"
                ? "Clarify"
                : tab === "approved"
                ? "Approved"
                : tab === "rejected"
                ? "Rejected"
                : tab === "invitation_codes"
                ? "Invitation Code"
                : "All";
            const count =
              tab === "pending_review"
                ? stats.pending
                : tab === "clarification_requested"
                ? stats.clarification
                : tab === "approved"
                ? stats.approved
                : tab === "rejected"
                ? stats.rejected
                : tab === "invitation_codes"
                ? totalShareableInvitations ?? shareableInvitations?.length ?? 0
                : undefined;

            return (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.filterTab, active && styles.filterTabActive]}
                onPress={() => setFilter(tab)}
              >
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {label}
                </Text>
                {count !== undefined && count > 0 ? (
                  <View style={[styles.tabBadge, active && styles.tabBadgeActive]}>
                    <Text style={[styles.tabBadgeText, active && styles.tabBadgeTextActive]}>
                      {count}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={
            filter === "invitation_codes"
              ? "Search member name, phone, or code..."
              : "Search member name, phone, or plan..."
          }
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
        />
      </View>

      {filter === "invitation_codes" ? (
        !shareableInvitations || shareableInvitations.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="key-outline" size={44} color={colors.textSecondary} />
            <Text style={styles.emptyTitle}>No invitation codes found</Text>
            <Text style={styles.emptyText}>
              {search?.trim()
                ? "No invitation codes match your search."
                : "Create a member invitation to see its code and shareable link here."}
            </Text>
          </View>
        ) : (
          <View style={styles.inviteLinksSection}>
            <Text style={styles.inviteLinksSectionTitle}>
              Member Invitation Codes & Shareable Links
            </Text>
            {shareableInvitations.map((inv: ShareableMemberInviteItem) =>
              renderInvitationCodeBox({
                keyPrefix: `mob-share-inv-${inv.id}`,
                invitationId: inv.id,
                recipientLabel: inv.secondaryLabel
                  ? `${inv.recipientLabel} • ${inv.secondaryLabel}`
                  : inv.recipientLabel,
                phone: inv.secondaryLabel || inv.recipientLabel,
                code: inv.code,
                shareUrl: inv.shareUrl,
                isLiveToken: inv.isLiveToken,
                referenceCode: inv.referenceCode,
              }),
            )}
          </View>
        )
      ) : claims.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="document-text-outline" size={44} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>No claims found</Text>
          <Text style={styles.emptyText}>
            {search?.trim()
              ? "No claims match your search."
              : filter === "pending_review"
              ? "No pending membership claims awaiting verification."
              : "No claims matching the selected filter."}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>{claims.map(renderClaimCard)}</View>
      )}

      {/* Approve / Correction Modal */}
      <Modal visible={activeModal === "approve"} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Verify & Approve Membership</Text>
            <Text style={styles.modalSubtitle}>
              Confirm or correct the member's verified plan, dates, and amount paid.
            </Text>

            <View style={{ gap: 10 }}>
              <View>
                <Text style={styles.detailLabel}>Select Verified Plan</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {plans.map((p: any) => {
                      const isSel = approveDraft.planId === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => setApproveDraft((prev) => ({ ...prev, planId: p.id }))}
                          style={{
                            paddingVertical: 6,
                            paddingHorizontal: 12,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: isSel ? "#E91E63" : colors.border,
                            backgroundColor: isSel ? "#E91E63" : colors.background,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: isSel ? "700" : "500",
                              color: isSel ? "#FFFFFF" : colors.ink,
                            }}
                          >
                            {p.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              <View>
                <Text style={styles.detailLabel}>Verified Joining Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={approveDraft.joinDate}
                  onChangeText={(v) => setApproveDraft((prev) => ({ ...prev, joinDate: v }))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.muted}
                />
              </View>

              <View>
                <Text style={styles.detailLabel}>Verified Expiry Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={approveDraft.expiryDate}
                  onChangeText={(v) => setApproveDraft((prev) => ({ ...prev, expiryDate: v }))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.muted}
                />
              </View>

              <View>
                <Text style={styles.detailLabel}>Verified Amount Paid</Text>
                <TextInput
                  style={styles.modalInput}
                  value={approveDraft.amountDollars}
                  onChangeText={(v) => setApproveDraft((prev) => ({ ...prev, amountDollars: v }))}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor={colors.muted}
                />
              </View>
            </View>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={closeModal}
                style={[styles.actionBtn, styles.btnClarify, { flex: undefined, minWidth: 90 }]}
              >
                <Text style={styles.btnTextSecondary}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmApprove}
                disabled={reviewMutation.isPending}
                style={[styles.actionBtn, styles.btnApprove, { flex: undefined, minWidth: 130 }]}
              >
                <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
                <Text style={styles.btnTextApprove}>
                  {reviewMutation.isPending ? "Approving..." : "Confirm & Approve"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Clarification Modal */}
      <Modal visible={activeModal === "clarify"} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Request Clarification</Text>
            <Text style={styles.modalSubtitle}>
              Ask the member to verify or update their details (e.g. upload receipt, confirm expiry).
            </Text>

            <TextInput
              style={[styles.modalInput, { minHeight: 90, textAlignVertical: "top" }]}
              value={clarificationText}
              onChangeText={setClarificationText}
              placeholder="e.g. Please check your expiry date or upload proof of previous payment..."
              placeholderTextColor={colors.muted}
              multiline
            />

            <View style={styles.modalFooter}>
              <Pressable
                onPress={closeModal}
                style={[styles.actionBtn, styles.btnClarify, { flex: undefined, minWidth: 90 }]}
              >
                <Text style={styles.btnTextSecondary}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmClarify}
                disabled={reviewMutation.isPending || !clarificationText.trim()}
                style={[styles.actionBtn, styles.btnApprove, { flex: undefined, minWidth: 120 }]}
              >
                <Text style={styles.btnTextApprove}>
                  {reviewMutation.isPending ? "Sending..." : "Send Request"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Rejection Modal */}
      <Modal visible={activeModal === "reject"} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Reject Membership Claim</Text>
            <Text style={styles.modalSubtitle}>
              Specify why this claim cannot be verified or approved.
            </Text>

            <TextInput
              style={[styles.modalInput, { minHeight: 90, textAlignVertical: "top" }]}
              value={rejectionText}
              onChangeText={setRejectionText}
              placeholder="e.g. No matching record found in gym register..."
              placeholderTextColor={colors.muted}
              multiline
            />

            <View style={styles.modalFooter}>
              <Pressable
                onPress={closeModal}
                style={[styles.actionBtn, styles.btnClarify, { flex: undefined, minWidth: 90 }]}
              >
                <Text style={styles.btnTextSecondary}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmReject}
                disabled={reviewMutation.isPending}
                style={[styles.actionBtn, { backgroundColor: "#FF3B30", flex: undefined, minWidth: 120 }]}
              >
                <Text style={styles.btnTextApprove}>
                  {reviewMutation.isPending ? "Rejecting..." : "Confirm Reject"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
