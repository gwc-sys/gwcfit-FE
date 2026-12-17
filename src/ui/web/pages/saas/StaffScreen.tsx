import { Ionicons } from "@expo/vector-icons";
import type * as React from "react";
import { FlatList, Linking, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { showAlert } from "../../../../utils/appAlert";
import {
  BanSvg,
  DownloadSvg,
  DumbbellSvg,
  EditPenSvg,
  EyeSvg,
  HeadphonesSvg,
  SearchSvg,
  UsersSvg,
} from "../../../../components/icons/PulseSvgIcons";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import type {
  useCountCardPresentation,
  useDetailPresentation,
  useStaffScreenPresentation,
  useUserRowPresentation,
} from "../../../../screens/saas/StaffScreen";
import { getApiErrorMessage } from "../../../../services/api/client";
import type { ManagedUser, UserStatus } from "../../../../types/saas";
import { relatedDisplayName } from "../../../../utils/displayNames";
import { formatDate, formatRole, initials } from "../../../../utils/formatters";
import { DataState } from "../../components/DataState";
import { FormTextField } from "../../components/FormTextField";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { createStyles } from "../../styles/pages/saas/StaffScreen.styles";

function shortStaffCode(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
  return `STF-${clean || "USER"}`;
}

function roleDescription(role: string): string {
  if (role === "trainer") return "Workouts, diets & assigned members";
  if (role === "receptionist") return "Front-desk check-ins & payments";
  if (role === "gym_owner") return "Owner-level full gym access";
  return "Gym staff access";
}

function renderRoleBadgePill(user: ManagedUser, styles: ReturnType<typeof createStyles>) {
  if (user.role === "receptionist") {
    return (
      <View style={[styles.roleBadge, styles.roleBadgeReception]}>
        <Text style={styles.roleTextReception}>Reception</Text>
      </View>
    );
  }
  if (user.role === "trainer") {
    return (
      <View style={[styles.roleBadge, styles.roleBadgeTrainer]}>
        <Text style={styles.roleTextTrainer}>Trainer</Text>
      </View>
    );
  }
  if (user.role === "gym_owner") {
    return (
      <View style={[styles.roleBadge, styles.roleBadgeGymOwner]}>
        <Text style={styles.roleTextGymOwner}>Gym Owner</Text>
      </View>
    );
  }
  return (
    <View style={[styles.roleBadge, styles.roleBadgeDefault]}>
      <Text style={styles.roleTextDefault}>{formatRole(user.role)}</Text>
    </View>
  );
}

function renderStatusBadgePill(status: UserStatus, styles: ReturnType<typeof createStyles>) {
  if (status === "active") {
    return (
      <View style={styles.statusBadgeActive}>
        <View style={styles.statusDotActive} />
        <Text style={styles.statusTextActive}>Active</Text>
      </View>
    );
  }
  return (
    <View style={styles.statusBadgeInactive}>
      <View style={styles.statusDotInactive} />
      <Text style={styles.statusTextInactive}>Inactive</Text>
    </View>
  );
}

export function StaffScreenView({ model }: { model: ReturnType<typeof useStaffScreenPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return <AccessDeniedScreen />;
    }
    case "view2": {
      const {
        compact,
        usersQuery,
        countsQuery,
        colors,
        beginCreate,
        CountCard,
        users,
        counts,
        roleOptions,
        roleFilter,
        setRoleFilter,
        setSearch,
        search,
        showForm,
        editingUser,
        formErrors,
        setFormValues,
        formValues,
        createRoleOptions,
        createUser,
        updateUser,
        isMutating,
        submitForm,
        closeForm,
        selectedUser,
        setSelectedUser,
        beginEdit,
        notice,
        deactivateUser,
        UserRow,
        confirmDeactivate,
        setShowForm,
      } = model.props;

      const styles = createStyles(colors);

      const renderFilterIcon = (value: string, selected: boolean) => {
        const color = selected ? colors.textOnPrimary : colors.textSecondary;
        if (value === "all") return <UsersSvg size={15} color={color} />;
        if (value === "trainer") return <DumbbellSvg size={15} color={color} />;
        if (value === "receptionist") return <HeadphonesSvg size={15} color={color} />;
        return <UsersSvg size={15} color={color} />;
      };

      const totalStaffCount = counts.trainer + counts.receptionist || users.length;
      const formApiError = createUser.error
        ? getApiErrorMessage(createUser.error)
        : updateUser.error
          ? getApiErrorMessage(updateUser.error)
          : null;

      const heroAvatarStyle = (role: string) => {
        if (role === "receptionist" || role === "gym_owner") return styles.modalAvatarReception;
        return styles.modalAvatarTrainer;
      };

      const heroAvatarTextColor = (role: string) => {
        if (role === "receptionist" || role === "gym_owner") return colors.link;
        return colors.primary;
      };

      if (showForm) {
        return (
          <Screen scroll keyboard topInset={0} horizontalInset={0} contentContainerStyle={[styles.screen, compact && styles.screenCompact]}>
            {/* Sub-page Navigation Header */}
            <View style={styles.subpageHeader}>
              <View style={styles.subpageHeaderLeft}>
                <Pressable accessibilityRole="button" accessibilityLabel="Back to Staff" onPress={closeForm} style={styles.backButton}>
                  <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
                </Pressable>
                <View style={styles.subpageTitleBlock}>
                  <Text style={styles.subpageTitle} numberOfLines={1}>
                    {editingUser ? "Edit Staff Profile" : "Invite Staff Member"}
                  </Text>
                  <Text style={styles.subpageSubtitle} numberOfLines={1}>
                    {editingUser
                      ? `Editing ${editingUser.name} (${shortStaffCode(editingUser.id)})`
                      : "Create a trainer or receptionist account for this gym"}
                  </Text>
                </View>
              </View>
            </View>

            {/* Executive Identity Card */}
            {editingUser ? (
              <View style={styles.pageHeroCard}>
                <View style={styles.pageHeroIdentity}>
                  <View style={[styles.modalAvatar, heroAvatarStyle(editingUser.role)]}>
                    <Text style={[styles.modalAvatarText, { color: heroAvatarTextColor(editingUser.role) }]}>
                      {initials(editingUser.name)}
                    </Text>
                  </View>
                  <View style={styles.modalTitleBlock}>
                    <Text style={styles.modalKicker}>Edit Staff User</Text>
                    <Text style={styles.modalTitle} numberOfLines={1}>
                      {editingUser.name}
                    </Text>
                    <View style={styles.badgeStrip}>
                      {renderRoleBadgePill(editingUser, styles)}
                      {renderStatusBadgePill(editingUser.status, styles)}
                      <View style={styles.codePill}>
                        <Ionicons name="id-card-outline" size={13} color={colors.textSecondary} />
                        <Text style={styles.codePillText}>{shortStaffCode(editingUser.id)}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            ) : null}

            {/* Section 1: Personal & Login Credentials */}
            <View style={styles.pageSectionCard}>
              <Text style={styles.formSectionTitle}>Personal & Login Details</Text>
              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <FormTextField
                    autoComplete="off"
                    error={formErrors.name}
                    label="Full Name"
                    leftIcon="person-outline"
                    onChangeText={(value) => setFormValues((current) => ({ ...current, name: value }))}
                    placeholder="e.g. Rohan Sharma"
                    required
                    value={formValues.name}
                  />
                </View>
                <View style={styles.formCol}>
                  <FormTextField
                    autoCapitalize="none"
                    autoComplete="off"
                    error={formErrors.email}
                    keyboardType="email-address"
                    label="Email Address"
                    leftIcon="mail-outline"
                    onChangeText={(value) => setFormValues((current) => ({ ...current, email: value }))}
                    placeholder="staff@gym.com"
                    required
                    value={formValues.email}
                  />
                </View>
              </View>
              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <FormTextField
                    autoComplete="off"
                    error={formErrors.phone}
                    keyboardType="phone-pad"
                    label="Phone Number"
                    leftIcon="call-outline"
                    onChangeText={(value) => setFormValues((current) => ({ ...current, phone: value }))}
                    placeholder="+91 98765 43210"
                    value={formValues.phone}
                  />
                </View>
                <View style={styles.formCol}>
                  <FormTextField
                    autoComplete="new-password"
                    error={formErrors.password}
                    label={editingUser ? "New Password" : "Password"}
                    leftIcon="lock-closed-outline"
                    maxLength={72}
                    onChangeText={(value) => setFormValues((current) => ({ ...current, password: value }))}
                    placeholder={editingUser ? "Leave blank to keep current" : "Minimum 8 characters"}
                    required={!editingUser}
                    secureTextEntry
                    value={formValues.password}
                  />
                </View>
              </View>
            </View>

            {/* Section 2: Role & Access Status */}
            <View style={styles.pageSectionCard}>
              <Text style={styles.formSectionTitle}>Role & Access Control</Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Staff Role</Text>
                <View style={styles.roleOptionGrid}>
                  {createRoleOptions.map((option) => {
                    const selected = formValues.role === option.value;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        key={option.value}
                        onPress={() => setFormValues((current) => ({ ...current, role: option.value }))}
                        style={[styles.roleOptionCard, selected && styles.roleOptionCardSelected]}
                      >
                        <View style={styles.roleOptionTop}>
                          <View style={styles.roleOptionTitleWrap}>
                            <Ionicons name={option.icon} size={18} color={selected ? colors.textOnPrimary : colors.primary} />
                            <Text style={[styles.roleOptionTitle, selected && styles.roleOptionTitleSelected]}>
                              {formatRole(option.value)}
                            </Text>
                          </View>
                          {selected ? <Ionicons name="checkmark-circle" size={18} color={colors.textOnPrimary} /> : null}
                        </View>
                        <Text style={[styles.roleOptionDesc, selected && styles.roleOptionDescSelected]}>
                          {roleDescription(option.value)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {formErrors.role ? <Text style={styles.error}>{formErrors.role}</Text> : null}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Account Status</Text>
                <View style={styles.statusOptionRow}>
                  {(["active", "inactive"] as UserStatus[]).map((status) => {
                    const selected = formValues.status === status;
                    const isActiveOption = status === "active";
                    const selectedStyle = isActiveOption
                      ? styles.statusPillOptionActiveSelected
                      : styles.statusPillOptionInactiveSelected;
                    const accentColor = isActiveOption ? colors.success : colors.danger;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        key={status}
                        onPress={() => setFormValues((current) => ({ ...current, status }))}
                        style={[styles.statusPillOption, selected && selectedStyle]}
                      >
                        <Ionicons
                          name={isActiveOption ? "checkmark-circle-outline" : "pause-circle-outline"}
                          size={20}
                          color={selected ? accentColor : colors.textSecondary}
                        />
                        <View style={styles.statusOptionBody}>
                          <Text style={[styles.statusOptionTitle, selected && { color: accentColor }]}>
                            {isActiveOption ? "Active" : "Inactive"}
                          </Text>
                          <Text style={styles.statusOptionHint}>
                            {isActiveOption ? "Can sign in and use gym tools" : "Sign-in access suspended"}
                          </Text>
                        </View>
                        {selected ? <Ionicons name="checkmark-circle" size={18} color={accentColor} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <NoticeBanner message={formApiError} tone="error" />

            {/* Right-aligned Footer Actions */}
            <View style={styles.pageFooterBar}>
              <PrimaryButton
                disabled={isMutating}
                onPress={closeForm}
                style={styles.footerBtnCompact}
                title="Cancel"
                variant="secondary"
              />
              <PrimaryButton
                disabled={isMutating}
                loading={createUser.isPending || updateUser.isPending}
                onPress={submitForm}
                style={styles.footerBtnPrimary}
                title={editingUser ? "Save Changes" : "Create User"}
              />
            </View>
          </Screen>
        );
      }

      if (selectedUser) {
        return (
          <Screen scroll keyboard topInset={0} horizontalInset={0} contentContainerStyle={[styles.screen, compact && styles.screenCompact]}>
            {/* Sub-page Navigation Header */}
            <View style={styles.subpageHeader}>
              <View style={styles.subpageHeaderLeft}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to Staff"
                  onPress={() => setSelectedUser(null)}
                  style={styles.backButton}
                >
                  <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
                </Pressable>
                <View style={styles.subpageTitleBlock}>
                  <Text style={styles.subpageTitle}>Staff Profile</Text>
                  <Text style={styles.subpageSubtitle} numberOfLines={1}>
                    {shortStaffCode(selectedUser.id)}
                  </Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit staff profile"
                disabled={isMutating}
                onPress={() => beginEdit(selectedUser)}
                style={styles.subpageEditButton}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </Pressable>
            </View>

            <NoticeBanner message={deactivateUser.error ? getApiErrorMessage(deactivateUser.error) : null} tone="error" />

            {/* Executive Hero Card */}
            <View style={styles.pageHeroCard}>
              <View style={styles.pageHeroIdentity}>
                <View style={[styles.modalAvatar, heroAvatarStyle(selectedUser.role)]}>
                  <Text style={[styles.modalAvatarText, { color: heroAvatarTextColor(selectedUser.role) }]}>
                    {initials(selectedUser.name)}
                  </Text>
                </View>
                <View style={styles.modalTitleBlock}>
                  <Text style={styles.modalKicker}>Staff Profile</Text>
                  <Text style={styles.modalTitle} numberOfLines={2}>
                    {selectedUser.name}
                  </Text>
                  <View style={styles.badgeStrip}>
                    {renderRoleBadgePill(selectedUser, styles)}
                    {renderStatusBadgePill(selectedUser.status, styles)}
                    <View style={styles.codePill}>
                      <Ionicons name="id-card-outline" size={13} color={colors.textSecondary} />
                      <Text style={styles.codePillText}>{shortStaffCode(selectedUser.id)}</Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.pageHeroActions}>
                <PrimaryButton
                  disabled={isMutating}
                  icon="create-outline"
                  onPress={() => beginEdit(selectedUser)}
                  style={styles.footerBtnPrimary}
                  title="Edit Staff Profile"
                />
                {selectedUser.status === "active" ? (
                  <PrimaryButton
                    disabled={isMutating}
                    icon="ban-outline"
                    onPress={() => confirmDeactivate(selectedUser)}
                    style={styles.footerBtnCompact}
                    title="Deactivate"
                    variant="danger"
                  />
                ) : null}
              </View>
            </View>

            {/* Quick Highlight Strip */}
            <View style={styles.profileKpiGrid}>
              <View style={styles.profileKpiCard}>
                <Text style={styles.profileKpiLabel}>Role & Access</Text>
                <Text style={styles.profileKpiValue}>{formatRole(selectedUser.role)}</Text>
                <Text style={styles.profileKpiHint}>{roleDescription(selectedUser.role)}</Text>
              </View>
              <View style={styles.profileKpiCard}>
                <Text style={styles.profileKpiLabel}>Assigned Gym</Text>
                <Text style={styles.profileKpiValue} numberOfLines={1}>
                  {selectedUser.gym_id ? relatedDisplayName(selectedUser.gym_name, "Assigned gym") : "Not assigned"}
                </Text>
                <Text style={styles.profileKpiHint}>Active workplace location</Text>
              </View>
              <View style={styles.profileKpiCard}>
                <Text style={styles.profileKpiLabel}>Joined On</Text>
                <Text style={styles.profileKpiValue}>{formatDate(selectedUser.created_at)}</Text>
                <Text style={styles.profileKpiHint}>
                  {selectedUser.status === "active" ? "Account enabled for sign-in" : "Sign-in paused"}
                </Text>
              </View>
            </View>

            {/* Contact & Account Details */}
            <View style={styles.pageSectionCard}>
              <View style={styles.profileSectionHeader}>
                <Text style={styles.profileSectionTitle}>Contact & Account Information</Text>
                <Text style={styles.profileSectionSubtitle}>Direct contact & account status</Text>
              </View>

              <View style={styles.profileInfoGrid}>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => {
                    if (selectedUser.email) {
                      void Linking.openURL(`mailto:${selectedUser.email}`);
                    }
                  }}
                  style={[styles.profileInfoTile, styles.profileInfoTileInteractive]}
                >
                  <View style={styles.profileInfoIconBox}>
                    <Ionicons name="mail-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.profileInfoBody}>
                    <Text style={styles.profileInfoLabel}>Email Address</Text>
                    <Text style={[styles.profileInfoValue, styles.profileInfoLink]} numberOfLines={1}>
                      {selectedUser.email}
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={15} color={colors.textSecondary} />
                </Pressable>

                <Pressable
                  accessibilityRole={selectedUser.phone ? "link" : undefined}
                  disabled={!selectedUser.phone}
                  onPress={() => {
                    if (selectedUser.phone) {
                      void Linking.openURL(`tel:${selectedUser.phone}`);
                    }
                  }}
                  style={[styles.profileInfoTile, selectedUser.phone ? styles.profileInfoTileInteractive : null]}
                >
                  <View style={styles.profileInfoIconBox}>
                    <Ionicons name="call-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.profileInfoBody}>
                    <Text style={styles.profileInfoLabel}>Phone Number</Text>
                    <Text
                      style={[
                        styles.profileInfoValue,
                        selectedUser.phone ? styles.profileInfoLink : styles.profileInfoMuted,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedUser.phone || "Not added"}
                    </Text>
                  </View>
                  {selectedUser.phone ? <Ionicons name="open-outline" size={15} color={colors.textSecondary} /> : null}
                </Pressable>

                <View style={styles.profileInfoTile}>
                  <View style={styles.profileInfoIconBox}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.profileInfoBody}>
                    <Text style={styles.profileInfoLabel}>Account Status</Text>
                    <Text style={styles.profileInfoValue}>
                      {selectedUser.status === "active" ? "Active — Access Enabled" : "Inactive — Access Paused"}
                    </Text>
                  </View>
                </View>

                <View style={styles.profileInfoTile}>
                  <View style={styles.profileInfoIconBox}>
                    <Ionicons name="finger-print-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.profileInfoBody}>
                    <Text style={styles.profileInfoLabel}>Staff Reference</Text>
                    <Text style={styles.profileInfoValue} numberOfLines={1}>
                      {shortStaffCode(selectedUser.id)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Bottom Navigation Bar */}
            <View style={styles.pageFooterBar}>
              <PrimaryButton
                icon="arrow-back-outline"
                onPress={() => setSelectedUser(null)}
                style={styles.footerBtnCompact}
                title="Back to Staff List"
                variant="secondary"
              />
            </View>
          </Screen>
        );
      }

      return (
        <Screen
          scroll
          keyboard
          topInset={0}
          horizontalInset={0}
          contentContainerStyle={[styles.screen, compact && styles.screenCompact]}
          refreshControl={
            <RefreshControl
              refreshing={usersQuery.isFetching || countsQuery.isFetching}
              onRefresh={() => {
                usersQuery.refetch();
                countsQuery.refetch();
              }}
              tintColor={colors.primary}
            />
          }
        >
          {/* Header & Right Action Buttons */}
          <View style={[styles.pageHeader, compact && styles.pageHeaderCompact]}>
            <View>
              <Text style={styles.pageTitle}>Staff</Text>
              <Text style={styles.pageSubtitle}>Invite, manage and control staff for your gym</Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.headerButton}
                onPress={() => showAlert("Export users", "User export is ready to connect to your backend export endpoint.")}
              >
                <DownloadSvg size={15} color={colors.iconSecondary} />
                <Text style={styles.headerButtonText}>Export</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={beginCreate} style={styles.addButton}>
                <Ionicons name="person-add-outline" size={15} color={colors.textOnPrimary} />
                <Text style={styles.addButtonText}>Invite User</Text>
              </Pressable>
            </View>
          </View>

          {/* Stat KPI Cards */}
          <View style={styles.metrics}>
            <CountCard label="Total Staff" value={totalStaffCount} icon="people-circle-outline" />
            <CountCard label="Trainers" value={counts.trainer} icon="barbell-outline" />
            <CountCard label="Reception" value={counts.receptionist} icon="headset-outline" />
          </View>

          {/* Filter Pills / Role Tabs */}
          <View style={styles.filterRow}>
            {roleOptions.map((option) => {
              const selected = roleFilter === option.value;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  key={option.value}
                  onPress={() => setRoleFilter(option.value)}
                  style={[styles.filterPill, selected && styles.filterPillSelected]}
                >
                  {renderFilterIcon(option.value, selected)}
                  <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{option.label}</Text>
                  {selected && option.value === "all" ? (
                    <View style={styles.filterCountBadge}>
                      <Text style={styles.filterCountText}>{totalStaffCount}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {/* Full Width Search Bar */}
          <View style={styles.searchWrap}>
            <SearchSvg size={16} color={colors.iconSecondary} />
            <TextInput
              autoCapitalize="none"
              maxLength={120}
              onChangeText={setSearch}
              placeholder="Search name, email, or phone"
              placeholderTextColor={colors.placeholder}
              style={styles.searchInput}
              value={search}
            />
            {search ? (
              <Pressable accessibilityRole="button" onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={18} color={colors.iconSecondary} />
              </Pressable>
            ) : null}
          </View>

          <NoticeBanner message={notice} tone="success" />
          <NoticeBanner message={deactivateUser.error ? getApiErrorMessage(deactivateUser.error) : null} tone="error" />

          {/* Staff Table Card */}
          <View style={styles.tableCard}>
            <View style={styles.tableHeader}>
              <Text style={[styles.columnHeader, styles.userColumn]}>USER</Text>
              <Text style={[styles.columnHeader, styles.roleColumn]}>ROLE</Text>
              <Text style={[styles.columnHeader, styles.gymColumn]}>GYM</Text>
              <Text style={[styles.columnHeader, styles.statusColumn]}>STATUS</Text>
              <Text style={[styles.columnHeader, styles.joinColumn]}>JOINED ON</Text>
              <Text style={[styles.columnHeader, styles.actionColumn]}>ACTIONS</Text>
            </View>

            <DataState
              loading={usersQuery.isLoading}
              error={usersQuery.error ? getApiErrorMessage(usersQuery.error) : null}
              empty={!usersQuery.isLoading && users.length === 0}
              emptyTitle={search ? "No users match" : "No users found"}
              emptyMessage={search ? "Clear the search or try another detail." : "Create the first staff user for this gym."}
              emptyActionLabel={search ? "Clear Search" : "Create User"}
              onEmptyAction={search ? () => setSearch("") : beginCreate}
            />

            {users.length > 0 ? (
              <FlatList
                data={users}
                keyExtractor={(item) => item.id}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                renderItem={({ item }) => (
                  <UserRow
                    user={item}
                    compact={compact}
                    isBusy={isMutating}
                    onDeactivate={() => confirmDeactivate(item)}
                    onEdit={() => beginEdit(item)}
                    onView={() => {
                      setShowForm(false);
                      setSelectedUser(item);
                    }}
                  />
                )}
                scrollEnabled={false}
              />
            ) : null}
          </View>
        </Screen>
      );
    }
  }
}

export function CountCardView({ model }: { model: ReturnType<typeof useCountCardPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { icon, colors, value, label } = model.props;
      const styles = createStyles(colors);

      const renderIcon = () => {
        if (label.includes("Staff") || label.includes("Admins") || icon.includes("people")) {
          return <UsersSvg size={18} color={colors.primary} />;
        }
        if (label.includes("Trainer") || icon.includes("barbell")) {
          return <DumbbellSvg size={18} color={colors.primary} />;
        }
        if (label.includes("Reception") || icon.includes("headset")) {
          return <HeadphonesSvg size={18} color={colors.primary} />;
        }
        return <UsersSvg size={18} color={colors.primary} />;
      };

      return (
        <View style={styles.countCard}>
          <View style={styles.countIcon}>{renderIcon()}</View>
          <View>
            <Text style={styles.countValue}>{value}</Text>
            <Text style={styles.countLabel}>{label}</Text>
          </View>
        </View>
      );
    }
  }
}

export function DetailView({ model }: { model: ReturnType<typeof useDetailPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { label, value } = model.props;
      const styles = model.props.styles as unknown as ReturnType<typeof createStyles>;
      return (
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>{label}</Text>
          <Text style={styles.detailValue}>{value}</Text>
        </View>
      );
    }
  }
}

export function UserRowView({ model }: { model: ReturnType<typeof useUserRowPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { user, onView, colors, canEdit, isBusy, onEdit, onDeactivate } = model.props;
      const styles = createStyles(colors);

      const avatarStyle =
        user.role === "receptionist"
          ? styles.avatarReception
          : user.role === "trainer"
            ? styles.avatarTrainer
            : styles.avatarDefault;
      const avatarTextStyle = user.role === "receptionist" ? styles.avatarReceptionText : styles.avatarText;

      return (
        <View style={styles.userRow}>
          {/* USER COLUMN */}
          <View style={styles.userCell}>
            <View style={[styles.avatar, avatarStyle]}>
              <Text style={avatarTextStyle}>{initials(user.name)}</Text>
            </View>
            <View style={styles.userBody}>
              <Text style={styles.userName} numberOfLines={1}>
                {user.name}
              </Text>
              <Text style={styles.userMeta} numberOfLines={1}>
                {user.email}
              </Text>
              <Text style={styles.userPhone} numberOfLines={1}>
                {user.phone || "No phone"}
              </Text>
            </View>
          </View>

          {/* ROLE COLUMN */}
          <View style={styles.roleCell}>{renderRoleBadgePill(user, styles)}</View>

          {/* GYM COLUMN */}
          <View style={styles.gymCell}>
            <Text style={styles.cellText} numberOfLines={1}>
              {relatedDisplayName(user.gym_name, "Assigned gym") || "ZD Fitness"}
            </Text>
            <Text style={styles.gymSubtitle}>Current gym</Text>
          </View>

          {/* STATUS COLUMN */}
          <View style={styles.statusCell}>{renderStatusBadgePill(user.status, styles)}</View>

          {/* JOINED ON COLUMN */}
          <View style={styles.joinCell}>
            <Text style={styles.joinText}>{formatDate(user.created_at)}</Text>
          </View>

          {/* ACTIONS COLUMN */}
          <View style={styles.rowActions}>
            <Pressable
              accessibilityRole="button"
              onPress={onView}
              style={styles.actionCircleButton}
              accessibilityLabel="View user details"
            >
              <EyeSvg size={15} color={colors.iconSecondary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canEdit || isBusy}
              onPress={onEdit}
              style={[styles.actionCircleButton, (!canEdit || isBusy) && styles.disabledIcon]}
              accessibilityLabel="Edit user"
            >
              <EditPenSvg size={15} color={colors.iconSecondary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={isBusy || user.status === "inactive"}
              onPress={onDeactivate}
              style={[styles.actionCircleButton, (isBusy || user.status === "inactive") && styles.disabledIcon]}
              accessibilityLabel="Deactivate user"
            >
              <BanSvg size={15} color={colors.iconSecondary} />
            </Pressable>
          </View>
        </View>
      );
    }
  }
}
