import { useState } from "react";
import type * as React from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";

import { NoticeBanner } from "../components/NoticeBanner";
import { Screen } from "../components/Screen";
import { StatusBadge } from "../../../components/StatusBadge";
import { PulseDashboardHeader } from "../../../components/dashboard/PulseDashboardLayout";
import { createClaimsStyles } from "../styles/pages/saas/ExistingMemberClaimsScreen.styles";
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
    navigation,
    goBackToInvitations,
  } = model.props;

  const styles = createClaimsStyles(colors);
  const gymName = gymDisplayName || "ZD Fitness";

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    }
  };

  const handleShare = async (
    key: string,
    code: string,
    url: string,
    recipientName?: string | null,
    phone?: string | null,
    email?: string | null,
  ) => {
    const links = buildDirectShareUrls({
      gymName,
      code,
      shareUrl: url,
      recipientName,
      phone,
      email,
    });
    try {
      if (typeof navigator !== "undefined" && typeof (navigator as any).share === "function") {
        await (navigator as any).share({
          title: links.subject,
          text: links.message,
          url,
        });
        return;
      }
      await Share.share({ message: links.message, title: links.subject });
    } catch {
      await handleCopy(key, links.message);
    }
  };

  const renderInvitationCodeBox = (params: {
    keyPrefix: string;
    invitationId: string;
    recipientLabel?: string | null;
    phone?: string | null;
    email?: string | null;
    status?: string | null;
    expiresAt?: string | null;
    code: string | null;
    shareUrl: string | null;
    isLiveToken: boolean;
    referenceCode: string;
  }) => {
    const codeCopyKey = `${params.keyPrefix}-code`;
    const linkCopyKey = `${params.keyPrefix}-link`;
    const shareFallbackKey = `${params.keyPrefix}-share`;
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
        <View style={styles.inviteCodeHeader}>
          <Text style={styles.inviteCodeKicker}>INVITATION CODE & SHAREABLE LINK</Text>
          {params.recipientLabel ? (
            <View style={styles.inviteRecipientPill}>
              <Text style={styles.inviteRecipientPillText}>{params.recipientLabel}</Text>
            </View>
          ) : null}
        </View>

        {params.expiresAt || params.status ? (
          <Text style={styles.inviteLinksSectionSub}>
            {[
              params.status ? `Status: ${params.status[0].toUpperCase() + params.status.slice(1)}` : null,
              params.expiresAt ? `Expires ${new Date(params.expiresAt).toLocaleString()}` : null,
            ]
              .filter(Boolean)
              .join(" • ")}
          </Text>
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
                  size={14}
                  color={copiedKey === codeCopyKey ? "#34C759" : colors.ink}
                />
                <Text
                  style={[
                    styles.inviteActionPillText,
                    copiedKey === codeCopyKey && styles.inviteActionPillTextSuccess,
                  ]}
                >
                  {copiedKey === codeCopyKey ? "Code Copied" : "Copy Code"}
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
                  size={14}
                  color={copiedKey === linkCopyKey ? "#34C759" : "#007AFF"}
                />
                <Text
                  style={[
                    styles.inviteActionPillText,
                    styles.inviteActionPillTextBlue,
                    copiedKey === linkCopyKey && styles.inviteActionPillTextSuccess,
                  ]}
                >
                  {copiedKey === linkCopyKey ? "Link Copied" : "Copy Link"}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share"
                onPress={() =>
                  void handleShare(
                    shareFallbackKey,
                    params.code!,
                    params.shareUrl!,
                    params.recipientLabel,
                    params.phone,
                    params.email,
                  )
                }
                style={[
                  styles.inviteActionPill,
                  copiedKey === shareFallbackKey && styles.inviteActionPillSuccess,
                ]}
              >
                <Ionicons
                  name={copiedKey === shareFallbackKey ? "checkmark-outline" : "share-social-outline"}
                  size={14}
                  color={copiedKey === shareFallbackKey ? "#34C759" : colors.ink}
                />
                <Text
                  style={[
                    styles.inviteActionPillText,
                    copiedKey === shareFallbackKey && styles.inviteActionPillTextSuccess,
                  ]}
                >
                  {copiedKey === shareFallbackKey ? "Invite Copied" : "Share"}
                </Text>
              </Pressable>
            </View>

            {/* Direct App & Social Share Links */}
            <View style={styles.inviteShareChannelsRow}>
              <Text style={styles.inviteShareLabel}>Share directly:</Text>

              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Share on WhatsApp"
                onPress={() => void openDirectShareUrl(directLinks.whatsapp, Linking?.openURL)}
                style={[styles.inviteActionPill, styles.inviteActionPillWhatsApp]}
              >
                <Ionicons name="logo-whatsapp" size={14} color="#34C759" />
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
                <Ionicons name="mail-outline" size={14} color="#FF3B30" />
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
                <Ionicons name="paper-plane-outline" size={14} color="#007AFF" />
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
                <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.ink} />
                <Text style={styles.inviteActionPillText}>SMS</Text>
              </Pressable>

              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Share via Email app"
                onPress={() => void openDirectShareUrl(directLinks.email, Linking?.openURL)}
                style={styles.inviteActionPill}
              >
                <Ionicons name="send-outline" size={13} color={colors.ink} />
                <Text style={styles.inviteActionPillText}>Email App</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.inviteActionRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Generate Fresh Code & Share Link"
              disabled={reissueInvitation?.isPending}
              onPress={() => reissueInvitation?.mutate(params.invitationId)}
              style={[
                styles.inviteActionPill,
                styles.inviteActionPillPink,
                reissueInvitation?.isPending && { opacity: 0.6 },
              ]}
            >
              <Ionicons name="refresh-outline" size={14} color="#FFFFFF" />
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
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={styles.memberName}>{item.claimed_name}</Text>
            <Text style={styles.memberContact}>
              {item.claimed_phone}
              {item.claimed_email ? ` • ${item.claimed_email}` : ""}
            </Text>
          </View>
          <StatusBadge label={statusLabel} tone={badgeTone} />
        </View>

        <View style={styles.detailGrid}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Membership Plan</Text>
            <Text style={styles.detailValue}>
              {item.verified_plan_name || item.membership_plan_name || "General Membership"}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Amount Paid</Text>
            <Text style={styles.detailValue}>
              {item.currency} {((item.verified_amount_cents ?? item.amount_paid_cents) / 100).toFixed(2)}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Verified / Joined Date</Text>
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
                ? "Supporting receipt document attached"
                : "No receipt attached — Verify against your gym's offline register"}
            </Text>
          </View>
          {item.member_notes ? (
            <Text style={[styles.detailValue, { fontWeight: "400", fontStyle: "italic" }]}>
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
                keyPrefix: `claim-invite-${item.id}`,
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
              <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
              <Text style={styles.btnTextApprove}>Review & Approve</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.actionBtn, styles.btnClarify]}
              onPress={() => openClarifyModal(item)}
            >
              <Ionicons name="help-circle-outline" size={17} color={colors.ink} />
              <Text style={styles.btnTextSecondary}>Request Clarification</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.actionBtn, styles.btnReject]}
              onPress={() => openRejectModal(item)}
            >
              <Ionicons name="close-circle-outline" size={17} color="#FF3B30" />
              <Text style={[styles.btnTextSecondary, { color: "#FF3B30" }]}>Reject</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Screen scroll keyboard topInset={0} horizontalInset={0}>
      <View style={styles.page}>
        <PulseDashboardHeader
          title="Member Claims"
          subtitle="Review and verify onboarding claims submitted by existing gym members."
          onNotifications={() => navigation?.navigate?.("Notifications")}
        />

        {/* Top Navigation Bar */}
        <View style={styles.topActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to Invitations"
            onPress={goBackToInvitations}
            style={styles.backPill}
          >
            <Ionicons name="arrow-back" size={15} color={colors.ink} />
            <Text style={styles.backPillText}>Back to Invitations</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh member claims"
            onPress={() => {
              void claimsQuery.refetch();
              void invitationsQuery?.refetch?.();
            }}
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh-outline" size={15} color={colors.ink} />
            <Text style={styles.refreshBtnText}>
              {claimsQuery.isFetching || invitationsQuery?.isFetching ? "Refreshing..." : "Refresh"}
            </Text>
          </Pressable>
        </View>

        {notice ? <NoticeBanner tone={noticeTone ?? "success"} message={notice} /> : null}

        {/* Interactive Stat Cards */}
        <View style={styles.statsRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilter("pending_review")}
            style={[styles.statCard, filter === "pending_review" && styles.statCardActive]}
          >
            <Text style={[styles.statValue, { color: "#E91E63" }]}>{stats.pending}</Text>
            <Text style={styles.statLabel}>Pending Review</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilter("clarification_requested")}
            style={[styles.statCard, filter === "clarification_requested" && styles.statCardActive]}
          >
            <Text style={[styles.statValue, { color: "#007AFF" }]}>{stats.clarification}</Text>
            <Text style={styles.statLabel}>Clarification</Text>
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

        {/* Filter Tabs + Search Toolbar */}
        <View style={styles.toolbarCard}>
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
                  ? "Pending Review"
                  : tab === "clarification_requested"
                  ? "Clarification"
                  : tab === "approved"
                  ? "Approved"
                  : tab === "rejected"
                  ? "Rejected"
                  : tab === "invitation_codes"
                  ? "Invitation Code"
                  : "All Claims";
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

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={
                filter === "invitation_codes"
                  ? "Search invitation codes by member name, phone, or code..."
                  : "Search claims by member name, phone, email, or plan..."
              }
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
            />
          </View>
        </View>

        {/* Invitation Code Tab Content OR Claims List */}
        {filter === "invitation_codes" ? (
          invitationsQuery?.isLoading ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Loading invitation codes...</Text>
            </View>
          ) : !shareableInvitations || shareableInvitations.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="key-outline" size={44} color={colors.textSecondary} />
              <Text style={styles.emptyTitle}>No active invitation codes</Text>
              <Text style={styles.emptyText}>
                {search?.trim()
                  ? "No active member invitation codes match your search."
                  : "Only active member invitations appear here. Create a new member invitation to share its code and link."}
              </Text>
            </View>
          ) : (
            <View style={styles.inviteLinksSection}>
              <View style={styles.inviteLinksSectionHeader}>
                <View>
                  <Text style={styles.inviteLinksSectionTitle}>
                    Active Member Invitation Codes & Shareable Links
                  </Text>
                  <Text style={styles.inviteLinksSectionSub}>
                    Only active member invitations are listed here. Copy or share directly to help members join.
                  </Text>
                </View>
              </View>

              {shareableInvitations.map((inv: ShareableMemberInviteItem) =>
                renderInvitationCodeBox({
                  keyPrefix: `share-inv-${inv.id}`,
                  invitationId: inv.id,
                  recipientLabel: inv.secondaryLabel
                    ? `${inv.recipientLabel} • ${inv.secondaryLabel}`
                    : inv.recipientLabel,
                  phone: inv.secondaryLabel || inv.recipientLabel,
                  status: inv.status,
                  expiresAt: inv.expiresAt,
                  code: inv.code,
                  shareUrl: inv.shareUrl,
                  isLiveToken: inv.isLiveToken,
                  referenceCode: inv.referenceCode,
                }),
              )}
            </View>
          )
        ) : claimsQuery.isLoading ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Loading member claims...</Text>
          </View>
        ) : claims.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={44} color={colors.textSecondary} />
            <Text style={styles.emptyTitle}>No claims found</Text>
            <Text style={styles.emptyText}>
              {search?.trim()
                ? "No member claims match your search."
                : filter === "pending_review"
                ? "There are no pending membership claims awaiting verification."
                : "No member claims match the selected filter."}
            </Text>
          </View>
        ) : (
          <View style={styles.claimsList}>{claims.map(renderClaimCard)}</View>
        )}
      </View>

      {/* Approve Modal */}
      <Modal visible={activeModal === "approve"} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Verify & Approve Membership</Text>
            <Text style={styles.modalSubtitle}>
              Confirm or correct the member's verified plan, dates, and amount paid.
            </Text>

            <View style={{ gap: 14 }}>
              <View>
                <Text style={styles.detailLabel}>Select Verified Plan</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {plans.map((p: any) => {
                      const isSel = approveDraft.planId === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => setApproveDraft((prev) => ({ ...prev, planId: p.id }))}
                          style={{
                            paddingVertical: 8,
                            paddingHorizontal: 14,
                            borderRadius: 9,
                            borderWidth: 1,
                            borderColor: isSel ? "#E91E63" : colors.border,
                            backgroundColor: isSel ? "#E91E63" : colors.background,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 13,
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
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={styles.detailLabel}>Membership Start Date (YYYY-MM-DD)</Text>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {[
                      { label: "Today", offset: 0 },
                      { label: "Tomorrow", offset: 1 },
                    ].map(({ label, offset }) => {
                      const d = new Date();
                      d.setDate(d.getDate() + offset);
                      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                      const isActive = approveDraft.joinDate === iso;
                      return (
                        <Pressable
                          key={label}
                          accessibilityRole="button"
                          onPress={() => setApproveDraft((prev) => ({ ...prev, joinDate: iso }))}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 7,
                            borderWidth: 1,
                            borderColor: isActive ? "#E91E63" : colors.border,
                            backgroundColor: isActive ? "rgba(233,30,99,0.12)" : colors.background,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: isActive ? "#E91E63" : colors.textSecondary }}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <TextInput
                  style={styles.modalInput}
                  value={approveDraft.joinDate}
                  onChangeText={(v) => setApproveDraft((prev) => ({ ...prev, joinDate: v }))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.muted}
                />
              </View>

              <View>
                <Text style={styles.detailLabel}>Auto-Calculated End Date (based on selected plan)</Text>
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
                style={[styles.actionBtn, styles.btnClarify, { minWidth: 100 }]}
              >
                <Text style={styles.btnTextSecondary}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmApprove}
                disabled={reviewMutation.isPending}
                style={[styles.actionBtn, styles.btnApprove, { minWidth: 160 }]}
              >
                <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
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
              style={[styles.modalInput, { minHeight: 110, textAlignVertical: "top" }]}
              value={clarificationText}
              onChangeText={setClarificationText}
              placeholder="e.g. Please check your expiry date or upload proof of previous payment..."
              placeholderTextColor={colors.muted}
              multiline
            />

            <View style={styles.modalFooter}>
              <Pressable
                onPress={closeModal}
                style={[styles.actionBtn, styles.btnClarify, { minWidth: 100 }]}
              >
                <Text style={styles.btnTextSecondary}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmClarify}
                disabled={reviewMutation.isPending || !clarificationText.trim()}
                style={[styles.actionBtn, styles.btnApprove, { minWidth: 140 }]}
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
              style={[styles.modalInput, { minHeight: 110, textAlignVertical: "top" }]}
              value={rejectionText}
              onChangeText={setRejectionText}
              placeholder="e.g. No matching record found in gym register..."
              placeholderTextColor={colors.muted}
              multiline
            />

            <View style={styles.modalFooter}>
              <Pressable
                onPress={closeModal}
                style={[styles.actionBtn, styles.btnClarify, { minWidth: 100 }]}
              >
                <Text style={styles.btnTextSecondary}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmReject}
                disabled={reviewMutation.isPending}
                style={[styles.actionBtn, { backgroundColor: "#FF3B30", minWidth: 140 }]}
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
