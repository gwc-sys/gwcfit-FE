import { Pressable } from "../../components/NativePressable";
import { Ionicons } from "@expo/vector-icons";
import * as React from "react";
import { ActivityIndicator, Linking, ScrollView, Share, Text, TextInput, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { lightThemeColors } from "../../theme/theme";
import { getApiErrorMessage } from "../../../../services/api/client";
import {
  buildDirectShareUrls,
  buildInvitationReferenceCode,
  buildInvitationShareUrl,
  copyTextToClipboard,
  formatInvitationRecipient,
  openDirectShareUrl,
} from "../../../../utils/invitationLinkCache";
import type { useInvitationManagementScreenPresentation, useInvitationRowPresentation, useInviteStatPresentation } from "../../../../screens/saas/InvitationManagementScreen";

export function InvitationManagementScreenView({ model }: { model: ReturnType<typeof useInvitationManagementScreenPresentation> }): React.ReactNode {
  const reduceMotion = useReducedMotion();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
        styles,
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

      const gymDisplayName = user?.gym_name?.trim() || "ZD Fitness";
      const createdShareUrl = createdToken ? createdInviteUrl || buildInvitationShareUrl(createdToken) : null;

      const formattedToday = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      return (
        <Screen scroll keyboard>
          <View style={styles.page}>
            {/* Custom Screen Header matching reference */}
            <View style={styles.customHeader}>
              <View style={styles.headerTopRow}>
                <View style={styles.headerTitleGroup}>
                  <Text style={styles.headerMainTitle}>Invitations</Text>
                  <View style={styles.proBadge}>
                    <Text style={styles.proBadgeText}>PRO</Text>
                  </View>
                </View>
                <Text style={styles.headerDateText}>{formattedToday}</Text>
              </View>
              <Text style={styles.headerSubtitleText}>
                Invite people into your gym with a fixed role.
              </Text>
            </View>

            {/* 2x2 Stats Grid */}
            <View style={styles.stats}>
              <InviteStat
                icon="mail-outline"
                label="Total invitations"
                value={String(invitations.data?.length ?? 0)}
                color="#E91E63"
                styles={styles}
                active={historyFilter === "all"}
                onPress={() => setHistoryFilter("all")}
              />
              <InviteStat
                icon="flash-outline"
                label="Active invitations"
                value={String(activeCount)}
                color="#34C759"
                styles={styles}
                active={historyFilter === "active"}
                onPress={() => setHistoryFilter("active")}
              />
              <InviteStat
                icon="checkmark"
                label="Used invitations"
                value={String(usedCount)}
                color="#007AFF"
                styles={styles}
                active={historyFilter === "used"}
                onPress={() => setHistoryFilter("used")}
              />
              <InviteStat
                icon="ban-outline"
                label="Revoked invitations"
                value={String(revokedCount)}
                color="#FF3B30"
                styles={styles}
                active={historyFilter === "revoked"}
                onPress={() => setHistoryFilter("revoked")}
              />
            </View>

            {/* Create Invitation & History Sections */}
            <>
                {/* Create Invitation Card */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Create invitation</Text>
                  <Text style={styles.helper}>
                    Create a single-use code with a fixed role. Save or share now; it cannot be revealed again.
                  </Text>

                  {/* Role Selector Matrix */}
                  <View style={{ gap: 8 }}>
                    <Text style={styles.label}>Role</Text>
                    <View style={styles.rolesContainer}>
                      <View style={styles.roleGrid}>
                        {roles.map((candidate) => (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected: role === candidate }}
                            key={candidate}
                            onPress={() => setRole(candidate)}
                            style={[styles.role, role === candidate && styles.roleActive]}
                          >
                            <Text style={[styles.roleText, role === candidate && styles.roleTextActive]}>
                              {labels[candidate] || candidate}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>

                  {/* Role-Specific Form Fields */}
                  {role === "member" && canUseMemberOnboardingInvite ? (
                    <View
                      style={{
                        gap: 12,
                        marginTop: 4,
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: colors.background,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          gap: 6,
                          backgroundColor: colors.surface,
                          padding: 4,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: colors.border,
                        }}
                      >
                        <Pressable
                          accessibilityRole="tab"
                          accessibilityState={{ selected: !bulkMode }}
                          onPress={() => setBulkMode(false)}
                          style={{
                            flex: 1,
                            flexDirection: "row",
                            gap: 5,
                            paddingVertical: 9,
                            borderRadius: 9,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: !bulkMode ? "#E91E63" : "transparent",
                          }}
                        >
                          <Ionicons
                            name="person-add-outline"
                            size={14}
                            color={!bulkMode ? "#FFFFFF" : colors.textSecondary}
                          />
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: !bulkMode ? "700" : "600",
                              color: !bulkMode ? "#FFFFFF" : colors.textSecondary,
                            }}
                          >
                            Single Member
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="tab"
                          accessibilityState={{ selected: bulkMode }}
                          onPress={() => setBulkMode(true)}
                          style={{
                            flex: 1,
                            flexDirection: "row",
                            gap: 5,
                            paddingVertical: 9,
                            borderRadius: 9,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: bulkMode ? "#E91E63" : "transparent",
                          }}
                        >
                          <Ionicons
                            name="people-outline"
                            size={14}
                            color={bulkMode ? "#FFFFFF" : colors.textSecondary}
                          />
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: bulkMode ? "700" : "600",
                              color: bulkMode ? "#FFFFFF" : colors.textSecondary,
                            }}
                          >
                            Bulk Numbers
                          </Text>
                        </Pressable>
                      </View>

                      {!bulkMode ? (
                        <>
                          <View style={styles.inputGroup}>
                            <View style={styles.inputLabelRow}>
                              <Text style={styles.inputLabel}>Mobile Number</Text>
                              <Text style={styles.inputBadgeRequired}>Required</Text>
                            </View>
                            <View style={styles.inputBoxRow}>
                              <Ionicons name="call-outline" size={18} color={colors.textSecondary} />
                              <TextInput
                                value={existingPhone}
                                onChangeText={setExistingPhone}
                                keyboardType="phone-pad"
                                placeholder="e.g. +91 98765 43210"
                                placeholderTextColor={colors.muted}
                                style={styles.inputText}
                              />
                            </View>
                          </View>

                          <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Member Full Name (optional)</Text>
                            <View style={styles.inputBoxRow}>
                              <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
                              <TextInput
                                value={existingName}
                                onChangeText={setExistingName}
                                placeholder="e.g. Aarav Sharma"
                                placeholderTextColor={colors.muted}
                                style={styles.inputText}
                              />
                            </View>
                          </View>
                        </>
                      ) : (
                        <View style={{ gap: 10 }}>
                          <View style={styles.inputGroup}>
                            <View style={styles.inputLabelRow}>
                              <Text style={styles.inputLabel}>Member Mobile Number</Text>
                              <Text style={styles.inputBadgeRequired}>Required</Text>
                            </View>
                            <View style={styles.inputBoxRow}>
                              <Ionicons name="call-outline" size={18} color={colors.textSecondary} />
                              <TextInput
                                value={bulkDraftPhone ?? ""}
                                onChangeText={setBulkDraftPhone}
                                keyboardType="phone-pad"
                                placeholder="e.g. +91 98765 43210"
                                placeholderTextColor={colors.muted}
                                style={styles.inputText}
                              />
                            </View>
                          </View>

                          <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Member Name (optional)</Text>
                            <View style={styles.inputBoxRow}>
                              <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
                              <TextInput
                                value={bulkDraftName ?? ""}
                                onChangeText={setBulkDraftName}
                                placeholder="e.g. Aarav Sharma"
                                placeholderTextColor={colors.muted}
                                style={styles.inputText}
                              />
                            </View>
                          </View>

                          {bulkDraftError ? (
                            <Text style={{ fontSize: 12, fontWeight: "600", color: "#FF3B30" }}>
                              {bulkDraftError}
                            </Text>
                          ) : null}

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Add member to bulk list"
                            onPress={() => addBulkMember?.()}
                            style={{
                              height: 40,
                              borderRadius: 10,
                              backgroundColor: "rgba(233, 30, 99, 0.12)",
                              borderWidth: 1,
                              borderColor: "rgba(233, 30, 99, 0.30)",
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 6,
                            }}
                          >
                            <Ionicons name="add-circle-outline" size={16} color="#E91E63" />
                            <Text style={{ fontSize: 13, fontWeight: "700", color: "#E91E63" }}>
                              Add Member to List
                            </Text>
                          </Pressable>

                          <View style={{ gap: 6 }}>
                            <View style={styles.inputLabelRow}>
                              <Text style={styles.inputLabel}>
                                {`Members to Invite (${bulkMembers?.length ?? 0})`}
                              </Text>
                              {(bulkMembers?.length ?? 0) > 0 ? (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => clearBulkMembers?.()}
                                >
                                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#E91E63" }}>
                                    Clear all
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>

                            {(bulkMembers ?? []).map((member, idx) => (
                              <View
                                key={member.id}
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 8,
                                  paddingHorizontal: 10,
                                  paddingVertical: 8,
                                  borderRadius: 10,
                                  backgroundColor: colors.surface,
                                  borderWidth: 1,
                                  borderColor: colors.border,
                                }}
                              >
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={{ fontSize: 13, fontWeight: "700", color: colors.ink }} numberOfLines={1}>
                                    {`${idx + 1}. ${member.invited_name || member.phone}`}
                                  </Text>
                                  {member.invited_name ? (
                                    <Text style={{ fontSize: 11.5, color: colors.textSecondary }} numberOfLines={1}>
                                      {member.phone}
                                    </Text>
                                  ) : null}
                                </View>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Remove ${member.invited_name || member.phone}`}
                                  onPress={() => removeBulkMember?.(member.id)}
                                  style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 14,
                                    backgroundColor: "rgba(255, 59, 48, 0.12)",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  <Ionicons name="close" size={14} color="#FF3B30" />
                                </Pressable>
                              </View>
                            ))}
                          </View>
                        </View>
                      )}
                    </View>
                  ) : (
                    /* Restrict to email */
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Restrict to email (optional)</Text>
                      <View style={styles.inputBox}>
                        <TextInput
                          value={email}
                          onChangeText={setEmail}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          placeholder="e.g. ganesh.gwc@gmail.com"
                          placeholderTextColor={colors.muted}
                          style={styles.inputText}
                        />
                      </View>
                    </View>
                  )}

                  {/* Expires in hours */}
                  <View style={styles.inputGroup}>
                    <View style={styles.inputLabelRow}>
                      <Text style={styles.inputLabel}>Expires in hours</Text>
                      <Text style={styles.inputBadgeRequired}>Required (1–720 hrs)</Text>
                    </View>
                    <View style={styles.inputBoxRow}>
                      <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
                      <TextInput
                        value={hours}
                        onChangeText={setHours}
                        keyboardType="number-pad"
                        placeholder="168"
                        placeholderTextColor={colors.muted}
                        style={styles.inputText}
                      />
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

                  {/* Primary CTA */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create invitation"
                    onPress={issue}
                    disabled={createInvitation.isPending || createExistingMember.isPending || bulkCreateExistingMembers.isPending}
                    style={[
                      styles.primaryCta,
                      (createInvitation.isPending || createExistingMember.isPending || bulkCreateExistingMembers.isPending) && { opacity: 0.7 },
                    ]}
                  >
                    {createInvitation.isPending || createExistingMember.isPending || bulkCreateExistingMembers.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="paper-plane-outline" size={20} color="#FFFFFF" />
                        <Text style={styles.primaryCtaText}>
                          {role === "member" && canUseMemberOnboardingInvite
                            ? bulkMode
                              ? "Send Bulk Invitations"
                              : "Invite Existing Member"
                            : "Create invitation"}
                        </Text>
                      </>
                    )}
                  </Pressable>

                  {/* Created Token Box */}
                  {createdToken && createdShareUrl ? (
                    <View style={styles.tokenBox}>
                      <Text style={styles.tokenLabel}>INVITE CODE & SHARE LINK</Text>
                      <Text selectable style={styles.token}>
                        {createdToken}
                      </Text>
                      <Text selectable style={{ fontSize: 12, color: "#007AFF" }} numberOfLines={2}>
                        {createdShareUrl}
                      </Text>
                      {(() => {
                        const direct = buildDirectShareUrls({
                          gymName: gymDisplayName,
                          code: createdToken,
                          shareUrl: createdShareUrl,
                        });
                        return (
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                            <Pressable
                              accessibilityRole="link"
                              accessibilityLabel="Share on WhatsApp"
                              onPress={() => void openDirectShareUrl(direct.whatsapp, Linking?.openURL)}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 9,
                                backgroundColor: "rgba(52, 199, 89, 0.14)",
                                borderWidth: 1,
                                borderColor: "rgba(52, 199, 89, 0.30)",
                              }}
                            >
                              <Ionicons name="logo-whatsapp" size={13} color="#34C759" />
                              <Text style={{ fontSize: 12, fontWeight: "700", color: "#34C759" }}>WhatsApp</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="link"
                              accessibilityLabel="Share via Gmail"
                              onPress={() => void openDirectShareUrl(direct.gmail, Linking?.openURL)}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 9,
                                backgroundColor: "rgba(255, 59, 48, 0.12)",
                                borderWidth: 1,
                                borderColor: "rgba(255, 59, 48, 0.28)",
                              }}
                            >
                              <Ionicons name="mail-outline" size={13} color="#FF3B30" />
                              <Text style={{ fontSize: 12, fontWeight: "700", color: "#FF3B30" }}>Gmail</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="link"
                              accessibilityLabel="Share on Telegram"
                              onPress={() => void openDirectShareUrl(direct.telegram, Linking?.openURL)}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 9,
                                backgroundColor: "rgba(0, 122, 255, 0.14)",
                                borderWidth: 1,
                                borderColor: "rgba(0, 122, 255, 0.28)",
                              }}
                            >
                              <Ionicons name="paper-plane-outline" size={13} color="#007AFF" />
                              <Text style={{ fontSize: 12, fontWeight: "700", color: "#007AFF" }}>Telegram</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="link"
                              accessibilityLabel="Share via SMS"
                              onPress={() => void openDirectShareUrl(direct.sms, Linking?.openURL)}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 9,
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: colors.border,
                              }}
                            >
                              <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.ink} />
                              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.ink }}>SMS</Text>
                            </Pressable>
                          </View>
                        );
                      })()}
                      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                        <PrimaryButton
                          title="Share Link"
                          icon="share-outline"
                          variant="secondary"
                          style={{ flex: 1 }}
                          onPress={() =>
                            void Share.share({
                              message: `You're invited to join ${gymDisplayName} on PulseFit! Code: ${createdToken} | Link: ${createdShareUrl}`,
                            })
                          }
                        />
                        <PrimaryButton
                          title="Member Claims"
                          icon="shield-checkmark-outline"
                          variant="primary"
                          style={{ flex: 1 }}
                          onPress={() =>
                            navigation.navigate("MemberClaims", {
                              token: createdToken,
                              inviteUrl: createdShareUrl,
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}

                  {bulkResults && bulkResults.length > 0 ? (
                    <View style={styles.tokenBox}>
                      <Text style={styles.tokenLabel}>BULK INVITATIONS CREATED ({bulkResults.length})</Text>
                      <Text style={{ fontSize: 13, color: colors.ink, marginTop: 4 }}>
                        Successfully generated invitations for {bulkResults.length} mobile numbers. Members will complete their onboarding claim upon opening the link.
                      </Text>
                      <View style={{ marginTop: 8 }}>
                        <PrimaryButton
                          title="Review Claims"
                          icon="shield-checkmark-outline"
                          onPress={() => navigation.navigate("MemberClaims")}
                        />
                      </View>
                    </View>
                  ) : null}
                </View>

                {/* History Section */}
                <View style={styles.historySection}>
                  <View style={styles.historyHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyTitle}>Invitation history</Text>
                      <Text style={styles.historySubtitle}>
                        {`All invitations issued for ${gymDisplayName}`}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Open Member Claims page"
                        onPress={() => navigation.navigate("MemberClaims")}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          borderRadius: 999,
                          backgroundColor: "rgba(0, 122, 255, 0.14)",
                          borderWidth: 1,
                          borderColor: "rgba(0, 122, 255, 0.28)",
                        }}
                      >
                        <Ionicons name="shield-checkmark-outline" size={14} color="#007AFF" />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: "#007AFF" }}>Claims</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => invitations.refetch()}
                        accessibilityLabel="Refresh invitations"
                        style={styles.refreshCircleButton}
                      >
                        <Ionicons name="refresh-outline" size={18} color={colors.ink} />
                      </Pressable>
                    </View>
                  </View>

                  {/* Filter Pills */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterStrip}
                  >
                    {(["all", "active", "used", "revoked", "expired"] as const).map((status) => {
                      const isSelected = historyFilter === status;
                      return (
                        <Pressable
                          key={status}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => setHistoryFilter(status)}
                          style={[styles.filterPill, isSelected && styles.filterPillSelected]}
                        >
                          <Text style={[styles.filterPillText, isSelected && styles.filterPillTextSelected]}>
                            {status[0].toUpperCase() + status.slice(1)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Search Bar */}
                  <View style={styles.historySearchBar}>
                    <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
                    <TextInput
                      ref={historyInputRef}
                      value={historySearch}
                      onChangeText={setHistorySearch}
                      placeholder="Search invitations by email or role..."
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

                  {history.map((invite) => (
                    <InvitationRow
                      key={invite.id}
                      invite={invite}
                      styles={styles}
                      onRevoke={() => revokeInvitation.mutate(invite.id)}
                      onSelect={() => openInviteInMemberClaims?.(invite)}
                    />
                  ))}
                </View>
              </>
          </View>
        </Screen>
      );
    }
  }
}

export function InvitationRowView({ model }: { model: ReturnType<typeof useInvitationRowPresentation> }): React.ReactNode {
  const [copied, setCopied] = React.useState(false);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles, labels, invite, onRevoke, onSelect } = model.props;

      const displayCode = invite.token || buildInvitationReferenceCode(invite);
      const recipient = formatInvitationRecipient(invite);

      const handleCopy = async () => {
        try {
          const ok = await copyTextToClipboard(displayCode);
          if (!ok) {
            await Share.share({ message: displayCode });
          }
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // fallback
        }
      };

      const statusBadgeStyle =
        invite.status === "used"
          ? styles.badgeUsed
          : invite.status === "active"
          ? styles.badgeActive
          : invite.status === "revoked"
          ? styles.badgeRevoked
          : styles.badgeExpired;

      const statusTextStyle =
        invite.status === "used"
          ? styles.badgeTextUsed
          : invite.status === "active"
          ? styles.badgeTextActive
          : invite.status === "revoked"
          ? styles.badgeTextRevoked
          : styles.badgeTextExpired;

      const formattedExpires = new Date(invite.expires_at).toLocaleString("en-US", {
        month: "numeric",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });

      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${labels[invite.role] || invite.role} invitation for ${recipient.primary}`}
          onPress={onSelect}
          style={styles.historyCard}
        >
          {/* Row 1: Role • Recipient & Status */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardHeaderTitleRow}>
              <Text style={styles.cardRoleText}>{labels[invite.role] || invite.role}</Text>
              <Text style={styles.cardDot}>•</Text>
              <Text numberOfLines={1} style={styles.cardEmailText}>
                {recipient.secondary ? `${recipient.primary} (${recipient.secondary})` : recipient.primary}
              </Text>
            </View>
            <View style={[styles.badgePill, statusBadgeStyle]}>
              <Text style={[styles.badgeText, statusTextStyle]}>
                {invite.status === "used"
                  ? "Used"
                  : invite.status === "active"
                  ? "Active"
                  : invite.status === "revoked"
                  ? "Revoked"
                  : "Expired"}
              </Text>
            </View>
          </View>

          {/* Row 2: Gym • Expiration */}
          <Text numberOfLines={1} style={styles.cardMetaText}>
            {`${invite.gym_name ?? "ZD Fitness"} • expires ${formattedExpires}`}
          </Text>

          {/* Row 3: Code & Actions */}
          <View style={styles.cardFooterRow}>
            <Text style={styles.codeLabel}>
              Code: <Text selectable style={styles.codeValue}>{displayCode}</Text>
            </Text>

            <View style={styles.cardActionGroup}>
              {invite.status === "active" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={(e: any) => {
                    e?.stopPropagation?.();
                    onRevoke();
                  }}
                  style={styles.revokeButton}
                >
                  <Text style={styles.revokeText}>Revoke</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy invite code"
                onPress={(e: any) => {
                  e?.stopPropagation?.();
                  void handleCopy();
                }}
                style={[styles.copyButton, copied && styles.copyButtonActive]}
              >
                <Text style={styles.copyButtonText}>{copied ? "Copied" : "Copy"}</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      );
    }
  }
}

export function InviteStatView({ model }: { model: ReturnType<typeof useInviteStatPresentation> }): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const colors = theme?.colors ?? lightThemeColors;
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { onPress, styles, active, color, icon, label, value } = model.props;
      const lower = label.toLowerCase();
      const topLabel = lower.includes("total")
        ? "TOTAL"
        : lower.includes("active")
        ? "ACTIVE"
        : lower.includes("used")
        ? "USED"
        : lower.includes("revoked")
        ? "REVOKED"
        : label.toUpperCase();

      const valueColor =
        topLabel === "ACTIVE"
          ? "#34C759"
          : topLabel === "USED"
          ? "#007AFF"
          : topLabel === "REVOKED"
          ? "#FF3B30"
          : colors.ink;

      const iconColor =
        topLabel === "TOTAL"
          ? "#E91E63"
          : topLabel === "ACTIVE"
          ? "#34C759"
          : topLabel === "USED"
          ? "#007AFF"
          : "#FF3B30";

      const iconName: keyof typeof Ionicons.glyphMap =
        topLabel === "TOTAL"
          ? "mail-outline"
          : topLabel === "ACTIVE"
          ? "flash-outline"
          : topLabel === "USED"
          ? "checkmark"
          : "ban-outline";

      return (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          onPress={onPress}
          style={[styles.stat, active && styles.statActive]}
        >
          <View style={styles.statTopRow}>
            <Text style={styles.statLabel}>{topLabel}</Text>
            <Ionicons name={iconName} size={18} color={iconColor} />
          </View>
          <Text style={[styles.statValue, { color: valueColor }]}>{value}</Text>
          <Text style={styles.statSub}>{label}</Text>
        </Pressable>
      );
    }
  }
}
