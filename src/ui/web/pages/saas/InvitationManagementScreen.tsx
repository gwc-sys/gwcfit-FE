import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Linking, Pressable, Share, Text, TextInput, View } from "react-native";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { PulseDashboardHeader } from "../../../../components/dashboard/PulseDashboardLayout";
import {
  BanSvg,
  CheckCircleSvg,
  ClockSvg,
  MailSvg,
  SearchSvg,
  ZapSvg,
} from "../../../../components/icons/PulseSvgIcons";
import { createStyles } from "../../styles/pages/saas/InvitationManagementScreen.styles";
import { getApiErrorMessage } from "../../../../services/api/client";
import {
  buildDirectShareUrls,
  buildInvitationShareUrl,
  copyTextToClipboard,
  formatInvitationRecipient,
  openDirectShareUrl,
} from "../../../../utils/invitationLinkCache";
import type * as React from "react";
import type {
  useInvitationManagementScreenPresentation,
  useInvitationRowPresentation,
  useInviteStatPresentation,
} from "../../../../screens/saas/InvitationManagementScreen";

const EXPIRY_PRESETS = [
  { label: "24h", value: "24" },
  { label: "72h", value: "72" },
  { label: "7 days", value: "168" },
  { label: "30 days", value: "720" },
] as const;

export function InvitationManagementScreenView({
  model,
}: {
  model: ReturnType<typeof useInvitationManagementScreenPresentation>;
}): React.ReactNode {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showBulkPaste, setShowBulkPaste] = useState(false);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
        user,
        canUseMemberOnboardingInvite,
        historyInputRef,
        navigation,
        InviteStat,
        invitations,
        colors,
        historyFilter,
        setHistoryFilter,
        activeCount,
        usedCount,
        revokedCount,
        hours,
        roles,
        setRole,
        role,
        labels,
        email,
        setEmail,
        setHours,
        createInvitation,
        issue,
        createdToken,
        createdInviteUrl,
        createdInvitationId,
        createdRecipientLabel,
        prefillInquiryContext,
        clearPrefillInquiryContext,
        historySearch,
        setHistorySearch,
        revokeInvitation,
        history,
        InvitationRow,
        existingPhone,
        setExistingPhone,
        existingName,
        setExistingName,
        bulkMode,
        setBulkMode,
        bulkPhones,
        setBulkPhones,
        bulkDraftPhone,
        setBulkDraftPhone,
        bulkDraftName,
        setBulkDraftName,
        bulkMembers,
        bulkDraftError,
        addBulkMember,
        removeBulkMember,
        clearBulkMembers,
        importBulkText,
        parsedBulkPhones,
        bulkResults,
        createExistingMember,
        bulkCreateExistingMembers,
        openInviteInMemberClaims,
      } = model.props;

      const styles = createStyles(colors);
      const gymDisplayName = user?.gym_name?.trim() || "ZD Fitness";
      const isPending =
        createInvitation.isPending ||
        createExistingMember.isPending ||
        bulkCreateExistingMembers.isPending;

      const handleCopy = async (key: string, text: string) => {
        const ok = await copyTextToClipboard(text);
        if (ok) {
          setCopiedKey(key);
          setTimeout(() => {
            setCopiedKey((current) => (current === key ? null : current));
          }, 2000);
        }
      };

      const handleShareInvite = (code: string, url: string, recipientName?: string | null) => {
        const greeting = recipientName ? `Hi ${recipientName}, you're` : "You're";
        void Share.share({
          message: `${greeting} invited to join ${gymDisplayName} on PulseFit!\nInvitation Code: ${code}\nJoin Link: ${url}`,
        });
      };

      const createdShareUrl = createdToken
        ? createdInviteUrl || buildInvitationShareUrl(createdToken)
        : null;

      const bulkTotalReady =
        (bulkMembers?.length ?? 0) +
        ((bulkDraftPhone?.trim().length ?? 0) >= 7 ? 1 : 0) +
        (bulkMembers?.length ? 0 : parsedBulkPhones.length);

      const isSubmitDisabled =
        isPending ||
        (role === "member" &&
          canUseMemberOnboardingInvite &&
          (bulkMode ? bulkTotalReady === 0 : !existingPhone.trim()));

      return (
        <Screen scroll keyboard topInset={0} horizontalInset={0}>
          <View style={styles.page}>
            {/* Top Header */}
            <PulseDashboardHeader
              title="Invitations"
              subtitle="Invite members and staff into your gym with secure, single-use codes."
              onSearch={() => historyInputRef.current?.focus()}
              onNotifications={() => navigation.navigate("Notifications")}
            />

            {/* Row 1: 4 Stat Cards */}
            <View style={styles.stats}>
              <InviteStat
                icon="mail-outline"
                label="Total invitations"
                value={String(invitations.data?.length ?? 0)}
                color="#E91E63"
                styles={styles as any}
                active={historyFilter === "all"}
                onPress={() => setHistoryFilter("all")}
              />
              <InviteStat
                icon="flash-outline"
                label="Active invitations"
                value={String(activeCount)}
                color="#34C759"
                styles={styles as any}
                active={historyFilter === "active"}
                onPress={() => setHistoryFilter("active")}
              />
              <InviteStat
                icon="checkmark-done-outline"
                label="Used invitations"
                value={String(usedCount)}
                color="#007AFF"
                styles={styles as any}
                active={historyFilter === "used"}
                onPress={() => setHistoryFilter("used")}
              />
              <InviteStat
                icon="close-circle-outline"
                label="Revoked invitations"
                value={String(revokedCount)}
                color="#E91E63"
                styles={styles as any}
                active={historyFilter === "revoked"}
                onPress={() => setHistoryFilter("revoked")}
              />
            </View>

            {/* Main Two-Column Layout */}
            <View style={styles.grid}>
              {/* Left Column: Create invitation */}
              <View style={styles.createCard}>
                <View>
                  <Text style={styles.cardTitle}>Create invitation</Text>
                  <Text style={styles.helper}>
                    Generate a single-use invite code and shareable link with a fixed role.
                  </Text>
                </View>

                {prefillInquiryContext ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: "rgba(0,122,255,0.35)",
                      backgroundColor: "rgba(0,122,255,0.10)",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                      <Ionicons name="information-circle" size={16} color="#007AFF" />
                      <Text style={{ color: "#007AFF", fontSize: 12, fontWeight: "700", flex: 1 }}>
                        Pre-filled from Inquiry:{" "}
                        {[prefillInquiryContext.name, prefillInquiryContext.phone].filter(Boolean).join(" • ")}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Dismiss inquiry prefill notice"
                      onPress={() => clearPrefillInquiryContext?.()}
                    >
                      <Ionicons name="close" size={16} color="#007AFF" />
                    </Pressable>
                  </View>
                ) : null}

                {/* Role Selection */}
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>Role</Text>
                  <View style={styles.roles}>
                    {roles.map((candidate) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: role === candidate }}
                        key={candidate}
                        onPress={() => setRole(candidate)}
                        style={[styles.role, role === candidate && styles.roleActive]}
                      >
                        <Text style={[styles.roleText, role === candidate && styles.roleTextActive]}>
                          {labels[candidate]}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Role-Specific Form Fields */}
                {role === "member" && canUseMemberOnboardingInvite ? (
                  <View style={styles.modeSection}>
                    {/* High-Contrast Single Member / Bulk Numbers Segmented Control */}
                    <View style={styles.modeToggleTrack} accessibilityRole="tablist">
                      <Pressable
                        accessibilityRole="tab"
                        accessibilityLabel="Single Member"
                        accessibilityState={{ selected: !bulkMode }}
                        onPress={() => setBulkMode(false)}
                        style={[styles.modeToggleTab, !bulkMode && styles.modeToggleTabActive]}
                      >
                        <Ionicons
                          name="person-add-outline"
                          size={15}
                          color={!bulkMode ? "#FFFFFF" : colors.textSecondary}
                        />
                        <Text style={[styles.modeToggleText, !bulkMode && styles.modeToggleTextActive]}>
                          Single Member
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="tab"
                        accessibilityLabel="Bulk Numbers"
                        accessibilityState={{ selected: bulkMode }}
                        onPress={() => setBulkMode(true)}
                        style={[styles.modeToggleTab, bulkMode && styles.modeToggleTabActive]}
                      >
                        <Ionicons
                          name="people-outline"
                          size={15}
                          color={bulkMode ? "#FFFFFF" : colors.textSecondary}
                        />
                        <Text style={[styles.modeToggleText, bulkMode && styles.modeToggleTextActive]}>
                          Bulk Numbers
                        </Text>
                      </Pressable>
                    </View>

                    {!bulkMode ? (
                      <View style={{ gap: 12 }}>
                        <View style={styles.fieldBlock}>
                          <View style={styles.fieldHeader}>
                            <Text style={styles.fieldLabel}>Mobile Number</Text>
                            <Text style={styles.fieldRequired}>Required</Text>
                          </View>
                          <View style={styles.inputWithIcon}>
                            <Ionicons name="call-outline" size={16} color={colors.textSecondary} />
                            <TextInput
                              style={styles.inputWithIconText}
                              value={existingPhone}
                              onChangeText={setExistingPhone}
                              placeholder="e.g. +91 98765 43210"
                              placeholderTextColor={colors.muted}
                              keyboardType="phone-pad"
                            />
                          </View>
                        </View>

                        <View style={styles.fieldBlock}>
                          <View style={styles.fieldHeader}>
                            <Text style={styles.fieldLabel}>Member Full Name</Text>
                            <Text style={styles.fieldOptional}>Optional</Text>
                          </View>
                          <View style={styles.inputWithIcon}>
                            <Ionicons name="person-outline" size={16} color={colors.textSecondary} />
                            <TextInput
                              style={styles.inputWithIconText}
                              value={existingName}
                              onChangeText={setExistingName}
                              placeholder="e.g. Aarav Sharma"
                              placeholderTextColor={colors.muted}
                            />
                          </View>
                        </View>
                      </View>
                    ) : (
                      <View style={{ gap: 12 }}>
                        {/* Add Member (Mobile Number + Name) Builder Card */}
                        <View style={styles.bulkAddCard}>
                          <View style={styles.fieldBlock}>
                            <View style={styles.fieldHeader}>
                              <Text style={styles.fieldLabel}>Member Mobile Number</Text>
                              <Text style={styles.fieldRequired}>Required</Text>
                            </View>
                            <View style={styles.inputWithIcon}>
                              <Ionicons name="call-outline" size={16} color={colors.textSecondary} />
                              <TextInput
                                style={styles.inputWithIconText}
                                value={bulkDraftPhone ?? ""}
                                onChangeText={setBulkDraftPhone}
                                placeholder="e.g. +91 98765 43210"
                                placeholderTextColor={colors.muted}
                                keyboardType="phone-pad"
                              />
                            </View>
                          </View>

                          <View style={styles.fieldBlock}>
                            <View style={styles.fieldHeader}>
                              <Text style={styles.fieldLabel}>Member Name</Text>
                              <Text style={styles.fieldOptional}>Optional</Text>
                            </View>
                            <View style={styles.inputWithIcon}>
                              <Ionicons name="person-outline" size={16} color={colors.textSecondary} />
                              <TextInput
                                style={styles.inputWithIconText}
                                value={bulkDraftName ?? ""}
                                onChangeText={setBulkDraftName}
                                onSubmitEditing={() => addBulkMember?.()}
                                placeholder="e.g. Aarav Sharma"
                                placeholderTextColor={colors.muted}
                              />
                            </View>
                          </View>

                          {bulkDraftError ? (
                            <Text style={styles.bulkErrorText}>{bulkDraftError}</Text>
                          ) : null}

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Add member to bulk list"
                            onPress={() => addBulkMember?.()}
                            disabled={!bulkDraftPhone?.trim()}
                            style={[
                              styles.bulkAddBtn,
                              !bulkDraftPhone?.trim() && styles.bulkAddBtnDisabled,
                            ]}
                          >
                            <Ionicons name="add-circle-outline" size={16} color="#E91E63" />
                            <Text style={styles.bulkAddBtnText}>Add Member to List</Text>
                          </Pressable>
                        </View>

                        {/* Queued Members Header & List */}
                        <View style={styles.bulkQueueSection}>
                          <View style={styles.bulkQueueHeader}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                              <Text style={styles.fieldLabel}>Members to Invite</Text>
                              <View
                                style={[
                                  styles.bulkCountBadge,
                                  (bulkMembers?.length ?? 0) === 0 && styles.bulkCountBadgeEmpty,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.bulkCountBadgeText,
                                    (bulkMembers?.length ?? 0) === 0 && styles.bulkCountBadgeTextEmpty,
                                  ]}
                                >
                                  {(bulkMembers?.length ?? 0) === 1
                                    ? "1 member"
                                    : `${bulkMembers?.length ?? 0} members`}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.bulkQueueActions}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Toggle paste list"
                                onPress={() => setShowBulkPaste((v) => !v)}
                                style={styles.bulkPasteToggleBtn}
                              >
                                <Ionicons
                                  name={showBulkPaste ? "chevron-up-outline" : "clipboard-outline"}
                                  size={13}
                                  color="#007AFF"
                                />
                                <Text style={styles.bulkPasteToggleText}>
                                  {showBulkPaste ? "Hide Paste" : "Paste List"}
                                </Text>
                              </Pressable>
                              {(bulkMembers?.length ?? 0) > 0 ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel="Clear bulk members list"
                                  onPress={() => clearBulkMembers?.()}
                                  style={styles.bulkClearBtn}
                                >
                                  <Text style={styles.bulkClearText}>Clear all</Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>

                          {showBulkPaste ? (
                            <View style={styles.bulkPastePanel}>
                              <Text style={styles.inputHelper}>
                                Paste one member per line as "Name, Phone" or just Phone numbers:
                              </Text>
                              <TextInput
                                style={styles.bulkTextArea}
                                value={bulkPhones}
                                onChangeText={setBulkPhones}
                                multiline
                                numberOfLines={3}
                                placeholder={"Aarav Sharma, +91 98765 11111\nPriya Patel, +91 98765 22222"}
                                placeholderTextColor={colors.muted}
                              />
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Import pasted members"
                                onPress={() => {
                                  importBulkText?.();
                                  setShowBulkPaste(false);
                                }}
                                disabled={!bulkPhones.trim()}
                                style={[
                                  styles.bulkAddBtn,
                                  !bulkPhones.trim() && styles.bulkAddBtnDisabled,
                                ]}
                              >
                                <Ionicons name="checkmark-outline" size={15} color="#E91E63" />
                                <Text style={styles.bulkAddBtnText}>Add Pasted Members</Text>
                              </Pressable>
                            </View>
                          ) : null}

                          {(bulkMembers?.length ?? 0) === 0 ? (
                            <View style={styles.bulkEmptyBox}>
                              <Ionicons name="people-outline" size={18} color={colors.textSecondary} />
                              <Text style={styles.bulkEmptyText}>
                                Add members above with their mobile number and name, or click Paste List.
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.bulkQueueList}>
                              {bulkMembers.map((member, index) => (
                                <View key={member.id} style={styles.bulkQueueItem}>
                                  <View style={styles.bulkQueueLeft}>
                                    <View style={styles.bulkIndexBadge}>
                                      <Text style={styles.bulkIndexText}>{index + 1}</Text>
                                    </View>
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                      <Text style={styles.bulkMemberPrimary} numberOfLines={1}>
                                        {member.invited_name || member.phone}
                                      </Text>
                                      {member.invited_name ? (
                                        <Text style={styles.bulkMemberSecondary} numberOfLines={1}>
                                          {member.phone}
                                        </Text>
                                      ) : null}
                                    </View>
                                  </View>
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Remove ${member.invited_name || member.phone}`}
                                    onPress={() => removeBulkMember?.(member.id)}
                                    style={styles.bulkRemoveBtn}
                                  >
                                    <Ionicons name="close" size={14} color="#FF3B30" />
                                  </Pressable>
                                </View>
                              ))}
                            </View>
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                ) : (
                  /* Restrict to email */
                  <View style={styles.fieldBlock}>
                    <View style={styles.fieldHeader}>
                      <Text style={styles.fieldLabel}>Restrict to Email</Text>
                      <Text style={styles.fieldOptional}>Optional</Text>
                    </View>
                    <View style={styles.inputWithIconPlain}>
                      <Ionicons name="mail-outline" size={16} color={colors.textSecondary} />
                      <TextInput
                        style={styles.inputWithIconText}
                        value={email}
                        onChangeText={setEmail}
                        placeholder="e.g. trainer@zdfitness.com"
                        placeholderTextColor={colors.muted}
                        autoCapitalize="none"
                        keyboardType="email-address"
                      />
                    </View>
                  </View>
                )}

                {/* Expires in hours */}
                <View style={styles.fieldBlock}>
                  <View style={styles.fieldHeader}>
                    <Text style={styles.fieldLabel}>Expires in hours</Text>
                    <Text style={styles.fieldRequired}>1–720 hrs</Text>
                  </View>
                  <View style={styles.inputWithIconPlain}>
                    <ClockSvg size={16} color={colors.muted} />
                    <TextInput
                      style={styles.inputWithIconText}
                      value={hours}
                      onChangeText={setHours}
                      keyboardType="number-pad"
                      placeholder="168"
                      placeholderTextColor={colors.muted}
                    />
                  </View>
                  <View style={styles.presetRow}>
                    {EXPIRY_PRESETS.map((preset) => {
                      const active = hours.trim() === preset.value;
                      return (
                        <Pressable
                          key={preset.value}
                          accessibilityRole="button"
                          onPress={() => setHours(preset.value)}
                          style={[styles.presetChip, active && styles.presetChipActive]}
                        >
                          <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                            {preset.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <NoticeBanner
                  message={
                    createExistingMember.error
                      ? getApiErrorMessage(createExistingMember.error)
                      : bulkCreateExistingMembers.error
                      ? getApiErrorMessage(bulkCreateExistingMembers.error)
                      : createInvitation.error
                      ? getApiErrorMessage(createInvitation.error)
                      : null
                  }
                  tone="error"
                />

                {/* Submit Button */}
                <Pressable
                  accessibilityRole="button"
                  style={[styles.submitButton, isSubmitDisabled && styles.submitButtonDisabled]}
                  onPress={issue}
                  disabled={isSubmitDisabled}
                >
                  <Ionicons
                    name={bulkMode && role === "member" ? "people-outline" : "paper-plane-outline"}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.submitButtonText}>
                    {isPending
                      ? "Creating..."
                      : role === "member" && canUseMemberOnboardingInvite
                      ? bulkMode
                        ? bulkTotalReady > 0
                          ? `Send ${bulkTotalReady} Bulk ${bulkTotalReady === 1 ? "Invitation" : "Invitations"}`
                          : "Send Bulk Invitations"
                        : "Create Member Invitation"
                      : "Create Invitation"}
                  </Text>
                </Pressable>

                {/* Generated Code Display */}
                {createdToken && createdShareUrl ? (
                  <View style={styles.tokenBox}>
                    <Text style={styles.tokenLabel}>INVITATION CODE & SHAREABLE LINK</Text>
                    <Text selectable style={styles.token}>
                      {createdToken}
                    </Text>
                    <Text selectable style={styles.modalLinkValue} numberOfLines={2}>
                      {createdShareUrl}
                    </Text>
                    <View style={styles.modalInlineActions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void handleCopy("created-code", createdToken)}
                        style={[
                          styles.modalActionPill,
                          copiedKey === "created-code" && styles.modalActionPillSuccess,
                        ]}
                      >
                        <Ionicons
                          name={copiedKey === "created-code" ? "checkmark-outline" : "copy-outline"}
                          size={14}
                          color={copiedKey === "created-code" ? "#34C759" : colors.ink}
                        />
                        <Text
                          style={[
                            styles.modalActionPillText,
                            copiedKey === "created-code" && styles.modalActionPillTextSuccess,
                          ]}
                        >
                          {copiedKey === "created-code" ? "Code Copied" : "Copy Code"}
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void handleCopy("created-link", createdShareUrl)}
                        style={[
                          styles.modalActionPill,
                          styles.modalActionPillBlue,
                          copiedKey === "created-link" && styles.modalActionPillSuccess,
                        ]}
                      >
                        <Ionicons
                          name={copiedKey === "created-link" ? "checkmark-outline" : "link-outline"}
                          size={14}
                          color={copiedKey === "created-link" ? "#34C759" : "#007AFF"}
                        />
                        <Text
                          style={[
                            styles.modalActionPillText,
                            styles.modalActionPillTextBlue,
                            copiedKey === "created-link" && styles.modalActionPillTextSuccess,
                          ]}
                        >
                          {copiedKey === "created-link" ? "Link Copied" : "Copy Link"}
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleShareInvite(createdToken, createdShareUrl)}
                        style={styles.modalActionPill}
                      >
                        <Ionicons name="share-social-outline" size={14} color={colors.ink} />
                        <Text style={styles.modalActionPillText}>Share</Text>
                      </Pressable>

                      {role === "member" ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            navigation?.navigate?.("MemberClaims", {
                              invitationId: createdInvitationId ?? undefined,
                              token: createdToken,
                              inviteUrl: createdShareUrl,
                              recipientLabel: createdRecipientLabel ?? undefined,
                              initialTab: "invitation_codes",
                            })
                          }
                          style={[styles.modalActionPill, styles.modalActionPillBlue]}
                        >
                          <Ionicons name="shield-checkmark-outline" size={14} color="#007AFF" />
                          <Text style={[styles.modalActionPillText, styles.modalActionPillTextBlue]}>
                            View in Member Claims
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {(() => {
                      const direct = buildDirectShareUrls({
                        gymName: gymDisplayName,
                        code: createdToken,
                        shareUrl: createdShareUrl,
                      });
                      return (
                        <View style={styles.modalInlineActions}>
                          <Pressable
                            accessibilityRole="link"
                            accessibilityLabel="Share on WhatsApp"
                            onPress={() => void openDirectShareUrl(direct.whatsapp, Linking?.openURL)}
                            style={[styles.modalActionPill, styles.modalActionPillSuccess]}
                          >
                            <Ionicons name="logo-whatsapp" size={14} color="#34C759" />
                            <Text style={[styles.modalActionPillText, styles.modalActionPillTextSuccess]}>
                              WhatsApp
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="link"
                            accessibilityLabel="Share via Gmail"
                            onPress={() => void openDirectShareUrl(direct.gmail, Linking?.openURL)}
                            style={[
                              styles.modalActionPill,
                              { backgroundColor: "rgba(255, 59, 48, 0.12)", borderColor: "rgba(255, 59, 48, 0.30)" },
                            ]}
                          >
                            <Ionicons name="mail-outline" size={14} color="#FF3B30" />
                            <Text style={[styles.modalActionPillText, { color: "#FF3B30" }]}>Gmail</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="link"
                            accessibilityLabel="Share on Telegram"
                            onPress={() => void openDirectShareUrl(direct.telegram, Linking?.openURL)}
                            style={[styles.modalActionPill, styles.modalActionPillBlue]}
                          >
                            <Ionicons name="paper-plane-outline" size={14} color="#007AFF" />
                            <Text style={[styles.modalActionPillText, styles.modalActionPillTextBlue]}>
                              Telegram
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="link"
                            accessibilityLabel="Share via SMS"
                            onPress={() => void openDirectShareUrl(direct.sms, Linking?.openURL)}
                            style={styles.modalActionPill}
                          >
                            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.ink} />
                            <Text style={styles.modalActionPillText}>SMS</Text>
                          </Pressable>
                        </View>
                      );
                    })()}
                    <PrimaryButton
                      title="Open Member Claims Page"
                      icon="shield-checkmark-outline"
                      variant="primary"
                      onPress={() =>
                        navigation.navigate("MemberClaims", {
                          token: createdToken,
                          inviteUrl: createdShareUrl,
                        })
                      }
                    />
                  </View>
                ) : null}

                {bulkResults && bulkResults.length > 0 ? (
                  <View style={styles.tokenBox}>
                    <Text style={styles.tokenLabel}>
                      BULK INVITATIONS CREATED ({bulkResults.length})
                    </Text>
                    <Text style={{ fontSize: 12.5, color: colors.textSecondary }}>
                      Click any member below or in Invitation History to copy their code and share link.
                    </Text>
                    <View style={styles.bulkResultList}>
                      {bulkResults.slice(0, 6).map((item) => {
                        const shareLink = buildInvitationShareUrl(item.token, item.invite_url);
                        const copyId = `bulk-${item.id}`;
                        return (
                          <View key={item.id} style={styles.bulkResultRow}>
                            <Text style={styles.bulkResultPhone} numberOfLines={1}>
                              {item.invited_name ? `${item.invited_name} • ` : ""}
                              {item.phone || "Member"}
                            </Text>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => void handleCopy(copyId, shareLink)}
                              style={styles.bulkResultCopyBtn}
                            >
                              <Ionicons
                                name={copiedKey === copyId ? "checkmark-outline" : "link-outline"}
                                size={13}
                                color="#007AFF"
                              />
                              <Text style={styles.bulkResultCopyText}>
                                {copiedKey === copyId ? "Copied" : "Copy Link"}
                              </Text>
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                    <PrimaryButton
                      title="Open Member Claims Page"
                      icon="shield-checkmark-outline"
                      onPress={() => navigation.navigate("MemberClaims")}
                    />
                  </View>
                ) : null}
              </View>

              {/* Right Column: Invitation history */}
              <View style={styles.historyCard}>
                <View style={styles.listHeader}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={styles.historyTitle}>Invitation history</Text>
                    <Text style={styles.historySubtitle}>
                      All invitations issued for {gymDisplayName} — click any row to open Member Claims.
                    </Text>
                  </View>
                  <View style={styles.listHeaderActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open Member Claims page"
                      onPress={() => navigation.navigate("MemberClaims")}
                      style={styles.claimsShortcutBtn}
                    >
                      <Ionicons name="shield-checkmark-outline" size={14} color="#007AFF" />
                      <Text style={styles.claimsShortcutText}>Member Claims</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Refresh invitation history"
                      style={styles.refreshButton}
                      onPress={() => invitations.refetch()}
                    >
                      <Ionicons name="refresh-outline" size={17} color={colors.ink} />
                    </Pressable>
                  </View>
                </View>

                {/* History Filter Tabs */}
                <View style={styles.historyTabs} accessibilityRole="tablist">
                  {(["all", "active", "used", "revoked", "expired"] as const).map((status) => {
                    const isSelected = historyFilter === status;
                    return (
                      <Pressable
                        key={status}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setHistoryFilter(status)}
                        style={[styles.historyTab, isSelected && styles.historyTabActive]}
                      >
                        <Text style={[styles.historyTabText, isSelected && styles.historyTabTextActive]}>
                          {status[0].toUpperCase() + status.slice(1)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Search Bar */}
                <View style={styles.historySearchBox}>
                  <SearchSvg size={15} color={colors.muted} />
                  <TextInput
                    ref={historyInputRef}
                    value={historySearch}
                    onChangeText={setHistorySearch}
                    placeholder="Search by member name, phone, email, or role..."
                    placeholderTextColor={colors.muted}
                    style={styles.historySearchInput}
                  />
                </View>

                <NoticeBanner
                  message={
                    invitations.error
                      ? getApiErrorMessage(invitations.error)
                      : revokeInvitation.error
                      ? getApiErrorMessage(revokeInvitation.error)
                      : null
                  }
                  tone="error"
                />
                {invitations.isLoading ? <Text style={styles.empty}>Loading invitations...</Text> : null}
                {!invitations.isLoading && !invitations.error && history.length === 0 ? (
                  <Text style={styles.empty}>
                    {historySearch
                      ? "No invitations match your search."
                      : historyFilter === "all"
                      ? "No invitations yet."
                      : `No ${historyFilter} invitations.`}
                  </Text>
                ) : null}

                {/* List of Invitations */}
                {history.map((invite) => (
                  <InvitationRow
                    key={invite.id}
                    invite={invite}
                    styles={styles as any}
                    onRevoke={() => revokeInvitation.mutate(invite.id)}
                    onSelect={() => openInviteInMemberClaims(invite)}
                  />
                ))}
              </View>
            </View>
          </View>
        </Screen>
      );
    }
  }
}

export function InvitationRowView({
  model,
}: {
  model: ReturnType<typeof useInvitationRowPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { invite, onRevoke, onSelect, labels } = model.props;
      const styles = model.props.styles as unknown as ReturnType<typeof createStyles>;

      const roleLabel = labels[invite.role] ?? invite.role;
      const recipient = formatInvitationRecipient(invite);
      const titleText = recipient.secondary
        ? `${recipient.primary} • ${recipient.secondary}`
        : recipient.primary;
      const expiresFormatted = new Date(invite.expires_at).toLocaleString();
      const metaText = `${invite.gym_name ?? "ZD Fitness"} • expires ${expiresFormatted}`;

      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${roleLabel} invitation for ${recipient.primary}`}
          onPress={onSelect}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <View style={styles.rowCopy}>
            <View style={styles.rowTitleLine}>
              <View style={styles.rowRoleTag}>
                <Text style={styles.rowRoleTagText}>{roleLabel}</Text>
              </View>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {titleText}
              </Text>
            </View>
            <Text style={styles.rowMeta} numberOfLines={1}>
              {metaText}
            </Text>
            <Text style={styles.rowActionHint}>
              {invite.status === "active"
                ? "Open Invitation Code, share link & Member Claims ›"
                : "Open Member Claims ›"}
            </Text>
          </View>

          <View style={styles.rowRight}>
            {invite.status === "used" ? (
              <View style={[styles.badge, styles.badgeUsed]}>
                <Text style={styles.badgeTextUsed}>Used</Text>
              </View>
            ) : invite.status === "active" ? (
              <View style={[styles.badge, styles.badgeActive]}>
                <Text style={styles.badgeTextActive}>Active</Text>
              </View>
            ) : invite.status === "revoked" ? (
              <View style={[styles.badge, styles.badgeRevoked]}>
                <Text style={styles.badgeTextRevoked}>Revoked</Text>
              </View>
            ) : (
              <View style={[styles.badge, styles.badgeInactive]}>
                <Text style={styles.badgeTextInactive}>Expired</Text>
              </View>
            )}

            {invite.status === "active" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Revoke ${recipient.primary} invitation`}
                onPress={(e: any) => {
                  e?.stopPropagation?.();
                  onRevoke();
                }}
                style={styles.revokeButton}
              >
                <Text style={styles.revoke}>Revoke</Text>
              </Pressable>
            ) : null}

            <Ionicons name="chevron-forward" size={16} color="#007AFF" />
          </View>
        </Pressable>
      );
    }
  }
}

export function InviteStatView({
  model,
}: {
  model: ReturnType<typeof useInviteStatPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { onPress, active, label, value } = model.props;
      const styles = model.props.styles as unknown as ReturnType<typeof createStyles>;

      const renderStatIcon = () => {
        if (label.includes("Total") || label.includes("mail")) {
          return <MailSvg size={18} color="#E91E63" />;
        }
        if (label.includes("Active") || label.includes("flash")) {
          return <ZapSvg size={18} color="#34C759" />;
        }
        if (label.includes("Used") || label.includes("checkmark")) {
          return <CheckCircleSvg size={18} color="#007AFF" />;
        }
        return <BanSvg size={18} color="#E91E63" />;
      };

      const iconBgColor =
        label.includes("Total")
          ? "rgba(233, 30, 99, 0.12)"
          : label.includes("Active")
          ? "rgba(52, 199, 89, 0.12)"
          : label.includes("Used")
          ? "rgba(0, 122, 255, 0.12)"
          : "rgba(233, 30, 99, 0.12)";

      return (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          onPress={onPress}
          style={[styles.stat, active && styles.statActive]}
        >
          <View style={[styles.statIcon, { backgroundColor: iconBgColor }]}>
            {renderStatIcon()}
          </View>
          <View>
            <Text style={styles.statValue}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        </Pressable>
      );
    }
  }
}
