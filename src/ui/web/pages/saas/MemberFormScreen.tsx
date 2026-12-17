import { Controller } from "react-hook-form";
import { Ionicons } from "@expo/vector-icons";
import { Platform, Pressable, Text, View } from "react-native";
import { DataState } from "../../components/DataState";
import { DatePickerField } from "../../../../components/DatePickerField";
import { FormTextField } from "../../components/FormTextField";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { RelationshipSelectField } from "../../components/RelationshipSelectField";
import { Screen } from "../../components/Screen";
import { ScreenHeader } from "../../components/ScreenHeader";
import { getApiErrorMessage } from "../../../../services/api/client";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import type * as React from "react";
import type { useMemberFormScreenPresentation, useFieldPresentation } from "../../../../screens/saas/MemberFormScreen";
import type { createStyles as createWebFormStyles } from "../../styles/pages/saas/MemberFormScreen.styles";

type WebFormStyles = ReturnType<typeof createWebFormStyles>;
type ViewNoMemberProps = Extract<ReturnType<typeof useMemberFormScreenPresentation>, { kind: "viewNoMember" }>["props"];
type View2Props = Extract<ReturnType<typeof useMemberFormScreenPresentation>, { kind: "view2" }>["props"];

const STATUS_OPTIONS = [
  { value: "active", label: "Active", icon: "checkmark-circle-outline" as const, color: "#34C759" },
  { value: "inactive", label: "Inactive", icon: "pause-circle-outline" as const, color: "#FF3B30" },
  { value: "frozen", label: "Frozen", icon: "snow-outline" as const, color: "#007AFF" },
  { value: "pending_payment", label: "Pending Payment", icon: "time-outline" as const, color: "#E91E63" },
  { value: "expired", label: "Expired", icon: "alert-circle-outline" as const, color: "#FF3B30" },
] as const;

function formatMemberCodeDisplay(code?: string | null): string {
  const raw = String(code ?? "").trim();
  if (!raw) return "Not assigned";
  if (raw.length > 18 && raw.toUpperCase().startsWith("MBR-")) {
    return `${raw.slice(0, 8)}…${raw.slice(-4)}`;
  }
  return raw;
}

function formatStatusLabel(status?: string | null): string {
  const raw = String(status ?? "").trim();
  if (!raw) return "Unknown";
  return raw
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function getInitials(name?: string | null): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "M";
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function getStatusColors(status?: string | null): { bg: string; fg: string } {
  const key = String(status ?? "").trim().toLowerCase();
  if (key === "active") return { bg: "rgba(52, 199, 89, 0.14)", fg: "#34C759" };
  if (key === "frozen") return { bg: "rgba(0, 122, 255, 0.14)", fg: "#007AFF" };
  if (key === "expired" || key === "inactive") return { bg: "rgba(255, 59, 48, 0.14)", fg: "#FF3B30" };
  return { bg: "rgba(233, 30, 99, 0.14)", fg: "#E91E63" };
}

export function MemberFormScreenView({ model }: { model: ReturnType<typeof useMemberFormScreenPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return <AccessDeniedScreen />;
    }
    case "viewNoMember": {
      const { styles: rawStyles, navigation, onGoToMembers } = model.props as ViewNoMemberProps;
      const styles = (rawStyles ?? {}) as unknown as WebFormStyles;
      return (
        <Screen scroll keyboard maxWidth={960} contentContainerStyle={styles.screen}>
          <ScreenHeader title="Edit Member" subtitle="Member not specified" onBack={() => navigation.goBack()} />
          <View style={[styles.sectionCard ?? styles.form, { alignItems: "center", paddingVertical: 36, gap: 16 }]}>
            <Ionicons name="alert-circle-outline" size={40} color="#E91E63" />
            <Text style={{ fontSize: 16, fontWeight: "600", textAlign: "center" }}>
              Please select a member from the directory to edit.
            </Text>
            <PrimaryButton title="Go to Members" onPress={onGoToMembers} />
          </View>
        </Screen>
      );
    }
    case "view2": {
      const {
        styles: rawStyles,
        navigation,
        memberQuery,
        Field,
        control,
        errors,
        plansQuery,
        planOptions,
        trainersQuery,
        trainerOptions,
        handlePlanChange,
        handleStartDateChange,
        handleEndDateChange,
        updateMember,
        submit,
        colors,
        isDark: propIsDark,
      } = model.props as View2Props & {
        colors?: {
          ink?: string;
          muted?: string;
          primary?: string;
          surface?: string;
          background?: string;
          border?: string;
        };
        isDark?: boolean;
      };
      const styles = (rawStyles ?? {}) as unknown as WebFormStyles;

      const isDark =
        typeof propIsDark === "boolean"
          ? propIsDark
          : String(colors?.background ?? "").toLowerCase() === "#000000";
      const inkColor = colors?.ink ?? (isDark ? "#FFFFFF" : "#000000");
      const mutedColor = colors?.muted ?? (isDark ? "#F2F2F7" : "#1C1C1E");
      const primaryColor = colors?.primary ?? "#E91E63";
      const member = memberQuery.data;
      const memberFullName = member ? `${member.first_name} ${member.last_name}`.trim() : "";
      const memberStatusPalette = getStatusColors(member?.status);

      return (
        <Screen scroll keyboard maxWidth={960} contentContainerStyle={styles.screen}>
          <ScreenHeader
            title="Edit Member"
            subtitle={
              member
                ? "Update contact info, coach assignment, and membership details"
                : "Update tenant member details"
            }
            onBack={() => navigation.goBack()}
          />

          <DataState
            loading={memberQuery.isLoading}
            error={memberQuery.error ? getApiErrorMessage(memberQuery.error) : null}
          />

          <View style={styles.form ?? { gap: 20 }}>
            {member ? (
              <View style={styles.identityCard ?? { flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View style={styles.identityLeft ?? { flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <View style={styles.identityAvatar}>
                    <Text style={styles.identityAvatarText}>{getInitials(memberFullName || "Member")}</Text>
                  </View>
                  <View style={styles.identityTextWrap}>
                    <Text style={styles.identityName ?? { fontSize: 18, fontWeight: "700", color: inkColor }}>
                      {memberFullName}
                    </Text>
                    <View style={styles.identityMetaRow ?? { flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: memberStatusPalette.bg,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: memberStatusPalette.fg }}>
                          {formatStatusLabel(member.status)}
                        </Text>
                      </View>
                      <View
                        accessibilityLabel={`Member ID ${member.member_code}`}
                        style={styles.codePill}
                      >
                        <Ionicons name="id-card-outline" size={13} color={mutedColor} />
                        <Text style={styles.codePillText}>{formatMemberCodeDisplay(member.member_code)}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            ) : null}

            <View style={styles.sectionCard ?? styles.form}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIcon}>
                  <Ionicons name="person-outline" size={19} color={primaryColor} />
                </View>
                <View style={styles.sectionTitleWrap}>
                  <Text style={styles.groupTitle}>Personal Details</Text>
                  <Text style={styles.sectionSubtitle}>
                    Basic identity, contact channels, and workout visual preference.
                  </Text>
                </View>
              </View>

              <View style={styles.row ?? { gap: 16 }}>
                <View style={styles.col}>
                  <Field
                    control={control}
                    error={errors.first_name?.message}
                    label="First name"
                    leftIcon="person-outline"
                    name="first_name"
                    required
                  />
                </View>
                <View style={styles.col}>
                  <Field
                    control={control}
                    error={errors.last_name?.message}
                    label="Last name"
                    leftIcon="person-outline"
                    name="last_name"
                    required
                  />
                </View>
              </View>

              <View style={styles.row ?? { gap: 16 }}>
                <View style={styles.col}>
                  <Field
                    autoCapitalize="none"
                    control={control}
                    error={errors.email?.message}
                    keyboardType="email-address"
                    label="Email"
                    leftIcon="mail-outline"
                    name="email"
                    placeholder="member@example.com"
                  />
                </View>
                <View style={styles.col}>
                  <Field
                    control={control}
                    error={errors.phone?.message}
                    keyboardType="phone-pad"
                    label="Phone"
                    leftIcon="call-outline"
                    name="phone"
                    placeholder="+91 98765 43210"
                  />
                </View>
              </View>

              <Controller
                control={control}
                name="gender"
                render={({ field: { onChange, value } }) => (
                  <View style={styles.fieldGroup ?? { gap: 8 }}>
                    <Text style={styles.fieldLabel ?? styles.groupTitle}>Gender (Workout Images & Guide)</Text>
                    <View style={styles.genderRow ?? { flexDirection: "row", gap: 12 }}>
                      {(["Male", "Female"] as const).map((option) => {
                        const selected = String(value ?? "").toLowerCase() === option.toLowerCase();
                        const activeBg = option === "Female" ? "#E91E63" : "#007AFF";
                        const webRim =
                          Platform.OS === "web"
                            ? ({
                                boxShadow: selected
                                  ? `inset 0 0 0 1.5px ${activeBg}, 0 6px 18px ${option === "Female" ? "rgba(233,30,99,0.28)" : "rgba(0,122,255,0.28)"}`
                                  : isDark
                                    ? "inset 0 0 0 1px rgba(255, 255, 255, 0.14)"
                                    : "inset 0 0 0 1px rgba(15, 23, 42, 0.12)",
                              } as any)
                            : null;
                        return (
                          <Pressable
                            key={option}
                            accessibilityRole="button"
                            accessibilityLabel={`Set member gender to ${option}`}
                            accessibilityState={{ selected }}
                            onPress={() => onChange(option)}
                            style={[
                              {
                                flex: 1,
                                minWidth: 160,
                                minHeight: 46,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 8,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: selected ? activeBg : "rgba(128, 128, 128, 0.28)",
                                backgroundColor: selected
                                  ? activeBg
                                  : isDark
                                    ? "rgba(255, 255, 255, 0.04)"
                                    : "rgba(0, 0, 0, 0.03)",
                                paddingHorizontal: 14,
                              },
                              webRim,
                            ]}
                          >
                            <Ionicons
                              name={option === "Female" ? "female-outline" : "male-outline"}
                              size={17}
                              color={selected ? "#FFFFFF" : activeBg}
                            />
                            <Text
                              style={{
                                fontSize: 14,
                                fontWeight: "700",
                                color: selected ? "#FFFFFF" : activeBg,
                              }}
                            >
                              {option}
                            </Text>
                            {selected ? (
                              <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={styles.fieldHelper ?? { fontSize: 12, color: "rgba(128, 128, 128, 0.85)" }}>
                      Provides Male or Female workout exercise images & SVGs for this member.
                    </Text>
                  </View>
                )}
              />
            </View>

            <View style={styles.sectionCard ?? styles.form}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIcon}>
                  <Ionicons name="card-outline" size={19} color={primaryColor} />
                </View>
                <View style={styles.sectionTitleWrap}>
                  <Text style={styles.groupTitle}>Membership & Assignment</Text>
                  <Text style={styles.sectionSubtitle}>
                    Manage account status, active plan, assigned coach, and validity dates.
                  </Text>
                </View>
              </View>

              <Controller
                control={control}
                name="status"
                render={({ field: { onChange, value } }) => {
                  const normalizedCurrent = String(value ?? "active").trim().toLowerCase();
                  const hasPreset = STATUS_OPTIONS.some((item) => item.value === normalizedCurrent);
                  const allOptions = hasPreset
                    ? STATUS_OPTIONS
                    : [
                        ...STATUS_OPTIONS,
                        {
                          value: normalizedCurrent || "active",
                          label: formatStatusLabel(normalizedCurrent || "active"),
                          icon: "pulse-outline" as const,
                          color: "#E91E63",
                        },
                      ];
                  return (
                    <View style={styles.fieldGroup ?? { gap: 8 }}>
                      <Text style={styles.fieldLabel ?? styles.groupTitle}>Account Status</Text>
                      <View style={styles.statusRow ?? { flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                        {allOptions.map((option) => {
                          const selected = normalizedCurrent === option.value;
                          const webRim =
                            Platform.OS === "web"
                              ? ({
                                  boxShadow: selected
                                    ? `inset 0 0 0 1.5px ${option.color}`
                                    : isDark
                                      ? "inset 0 0 0 1px rgba(255, 255, 255, 0.14)"
                                      : "inset 0 0 0 1px rgba(15, 23, 42, 0.12)",
                                } as any)
                              : null;
                          return (
                            <Pressable
                              key={option.value}
                              accessibilityRole="button"
                              accessibilityLabel={`Set member status to ${option.label}`}
                              accessibilityState={{ selected }}
                              onPress={() => onChange(option.value)}
                              style={[
                                {
                                  minHeight: 40,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 7,
                                  borderRadius: 999,
                                  paddingHorizontal: 14,
                                  paddingVertical: 8,
                                  backgroundColor: selected
                                    ? isDark
                                      ? "rgba(255, 255, 255, 0.12)"
                                      : "rgba(0, 0, 0, 0.06)"
                                    : isDark
                                      ? "rgba(255, 255, 255, 0.04)"
                                      : "rgba(0, 0, 0, 0.025)",
                                },
                                webRim,
                              ]}
                            >
                              <Ionicons
                                name={option.icon}
                                size={16}
                                color={selected ? option.color : mutedColor}
                              />
                              <Text
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: selected ? "700" : "500",
                                  color: selected ? inkColor : mutedColor,
                                }}
                              >
                                {option.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      {errors.status?.message ? (
                        <Text style={styles.fieldError}>{errors.status.message}</Text>
                      ) : null}
                    </View>
                  );
                }}
              />

              <View style={styles.row ?? { gap: 16 }}>
                <View style={styles.col}>
                  <Controller
                    control={control}
                    name="membership_plan_id"
                    render={({ field: { value } }) => (
                      <RelationshipSelectField
                        error={
                          errors.membership_plan_id?.message ??
                          (plansQuery.error ? getApiErrorMessage(plansQuery.error) : null)
                        }
                        helperText="Select plan to automatically calculate expiration date."
                        icon="pricetag-outline"
                        label="Membership plan"
                        loading={plansQuery.isLoading || plansQuery.isFetching}
                        onChange={(nextValue) => handlePlanChange(nextValue ?? "")}
                        options={planOptions}
                        placeholder="Choose a membership plan"
                        value={String(value ?? "") || null}
                      />
                    )}
                  />
                </View>

                <View style={styles.col}>
                  <Controller
                    control={control}
                    name="trainer_id"
                    render={({ field: { onChange, value } }) => (
                      <RelationshipSelectField
                        error={
                          errors.trainer_id?.message ??
                          (trainersQuery.error ? getApiErrorMessage(trainersQuery.error) : null)
                        }
                        helperText="Assign a coach to this member."
                        icon="barbell-outline"
                        label="Trainer"
                        loading={trainersQuery.isLoading || trainersQuery.isFetching}
                        onChange={(nextValue) => onChange(nextValue ?? "")}
                        options={trainerOptions}
                        placeholder="Choose a trainer"
                        value={String(value ?? "") || null}
                      />
                    )}
                  />
                </View>
              </View>

              <View style={styles.row ?? { gap: 16 }}>
                <View style={styles.col}>
                  <Controller
                    control={control}
                    name="membership_starts_at"
                    render={({ field: { value } }) => (
                      <DatePickerField
                        label="Start date"
                        value={String(value ?? "")}
                        onChange={handleStartDateChange}
                        error={errors.membership_starts_at?.message}
                        helper="Membership start date (tap to open calendar)"
                      />
                    )}
                  />
                </View>

                <View style={styles.col}>
                  <Controller
                    control={control}
                    name="membership_ends_at"
                    render={({ field: { value } }) => (
                      <DatePickerField
                        label="End date"
                        value={String(value ?? "")}
                        onChange={handleEndDateChange}
                        error={errors.membership_ends_at?.message}
                        helper="Membership expiry date (auto-calculated from plan, tap to modify)"
                      />
                    )}
                  />
                </View>
              </View>

              <NoticeBanner
                message={updateMember.error ? getApiErrorMessage(updateMember.error) : null}
                tone="error"
              />

              <View style={styles.footerBar ?? { flexDirection: "row", justifyContent: "flex-end", gap: 12 }}>
                <PrimaryButton
                  title="Cancel"
                  variant="secondary"
                  onPress={() => navigation.goBack()}
                  style={styles.cancelButton}
                />
                <PrimaryButton
                  icon="save-outline"
                  loading={updateMember.isPending}
                  onPress={submit}
                  title="Save Changes"
                  style={styles.saveButton}
                />
              </View>
            </View>
          </View>
        </Screen>
      );
    }
  }
}

export function FieldView({ model }: { model: ReturnType<typeof useFieldPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { control, name, autoCapitalize, error, keyboardType, label, leftIcon, placeholder, required } = model.props;
      return (
        <Controller
          control={control}
          name={name}
          render={({ field: { onBlur, onChange, value } }) => (
            <FormTextField
              autoCapitalize={autoCapitalize}
              error={error}
              keyboardType={keyboardType}
              label={label}
              leftIcon={leftIcon}
              onBlur={onBlur}
              onChangeText={onChange}
              placeholder={placeholder ?? label}
              required={required}
              value={String(value ?? "")}
            />
          )}
        />
      );
    }
  }
}
