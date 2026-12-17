import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { AppHeader } from "../../components/AppHeader";
import { FormTextField } from "../../components/FormTextField";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { AppLogo } from "../../../../components/AppLogo";
import { getApiErrorMessage } from "../../../../services/api/client";
import type * as React from "react";
import type { useInvitationSignUpScreenPresentation } from "../../../../screens/auth/InvitationSignUpScreen";

export function InvitationSignUpScreenView({ model }: { model: ReturnType<typeof useInvitationSignUpScreenPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
        styles,
        navigation,
        colors,
        token,
        updateToken,
        invite,
        validation,
        roleLabels,
        gymName,
        setGymName,
        fullName,
        setFullName,
        email,
        setEmail,
        phone,
        setPhone,
        selectedPlanId,
        setSelectedPlanId,
        selectedPlan,
        estimatedStartDate,
        estimatedEndDate,
        password,
        setPassword,
        passwordVisible,
        setPasswordVisible,
        formError,
        registration,
        hasReceipt,
        setHasReceipt,
        receiptUrl,
        setReceiptUrl,
        memberNotes,
        setMemberNotes,
        receiptScanNotice,
      } = model.props;

      return (
        <Screen scroll keyboard>
          <View style={styles.container}>
            <AppHeader title="Create account" subtitle="Invitation-only access" onBack={() => navigation.goBack()} />
            <View style={styles.card}>
              <View style={styles.headingRow}>
                <AppLogo size={48} />
                <View style={styles.headingCopy}>
                  <Text style={styles.title}>Use your invitation</Text>
                  <Text style={styles.subtitle}>Your invitation securely assigns your gym and role. You cannot select them manually.</Text>
                </View>
              </View>
              <FormTextField
                label="Invitation token"
                value={token}
                onChangeText={updateToken}
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon="key-outline"
                required
              />
              <PrimaryButton
                title={invite ? "Invitation verified" : "Verify invitation"}
                icon={invite ? "checkmark-circle-outline" : "shield-checkmark-outline"}
                variant={invite ? "secondary" : "primary"}
                loading={validation.isPending}
                disabled={token.trim().length < 20 || Boolean(invite)}
                onPress={() => validation.mutate(token)}
              />
              <NoticeBanner message={validation.error ? getApiErrorMessage(validation.error) : null} tone="error" />

              {invite ? (
                <View style={styles.form}>
                  <View style={styles.assignment}>
                    <Text style={styles.assignmentLabel}>ASSIGNED ACCESS</Text>
                    <Text style={styles.assignmentValue}>{roleLabels[invite.role]}{invite.gym_name ? ` · ${invite.gym_name}` : " · New gym"}</Text>
                    <Text style={styles.expiry}>Expires {new Date(invite.expires_at).toLocaleString()}</Text>
                  </View>

                  {invite.role === "member" && invite.plans && invite.plans.length > 0 ? (
                    <View style={{ gap: 8, marginTop: 4, marginBottom: 8 }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.ink }}>
                        SELECT MEMBERSHIP PLAN <Text style={{ color: colors.danger || "#FF3B30" }}>*</Text>
                      </Text>
                      {invite.plans.map((p) => {
                        const isSelected = selectedPlanId === p.id;
                        return (
                          <Pressable
                            key={p.id}
                            accessibilityRole="button"
                            onPress={() => setSelectedPlanId(p.id)}
                            style={{
                              padding: 12,
                              borderRadius: 8,
                              borderWidth: isSelected ? 2 : 1,
                              borderColor: isSelected ? colors.primary : colors.border,
                              backgroundColor: isSelected ? colors.card : colors.surface,
                              flexDirection: "row",
                              justifyContent: "space-between",
                              alignItems: "center",
                              cursor: "pointer" as any
                            }}
                          >
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Text style={{ fontSize: 15, fontWeight: "700", color: isSelected ? colors.primary : colors.ink }}>{p.name}</Text>
                              {p.description ? <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{p.description}</Text> : null}
                              <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{p.duration_days} days</Text>
                            </View>
                            <View style={{ alignItems: "flex-end" }}>
                              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>
                                {(p.price_cents / 100).toLocaleString(undefined, { style: "currency", currency: p.currency })}
                              </Text>
                              <Ionicons
                                name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                                size={18}
                                color={isSelected ? colors.primary : colors.muted}
                              />
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {invite.role === "gym_owner" ? (
                    <FormTextField label="Gym name" value={gymName} onChangeText={setGymName} leftIcon="business-outline" required />
                  ) : null}
                  <FormTextField label="Full name" value={fullName} onChangeText={setFullName} leftIcon="person-outline" required />
                  <FormTextField
                    label="Mobile number"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    leftIcon="call-outline"
                    placeholder="e.g. 9876543210"
                    required
                  />
                  <FormTextField
                    label="Email"
                    value={email}
                    onChangeText={setEmail}
                    editable={!invite.email}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    leftIcon="mail-outline"
                    helper={invite.email ? "This invitation is restricted to this email." : undefined}
                    required
                  />
                  <FormTextField
                    label="Password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!passwordVisible}
                    maxLength={72}
                    leftIcon="lock-closed-outline"
                    required
                    right={
                      <Pressable accessibilityRole="button" onPress={() => setPasswordVisible((value) => !value)}>
                        <Ionicons name={passwordVisible ? "eye-off-outline" : "eye-outline"} size={21} color={colors.muted} />
                      </Pressable>
                    }
                  />

                  {invite.role === "member" && selectedPlan ? (
                    <View style={{ gap: 12, marginVertical: 12, padding: 16, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
                        <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>
                          Membership Plan &amp; Activation Summary
                        </Text>
                      </View>
                      <Text style={{ fontSize: 13, color: colors.muted }}>
                        Your membership dates are calculated automatically from your selected plan. Your gym owner or reception will confirm your start day and activate full access once payment is verified.
                      </Text>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                        <View style={{ flex: 1, minWidth: 140, padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.muted }}>SELECTED PLAN</Text>
                          <Text style={{ fontSize: 14, fontWeight: "800", color: colors.ink }}>{selectedPlan.name}</Text>
                          <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "700" }}>
                            {(selectedPlan.price_cents / 100).toLocaleString(undefined, { style: "currency", currency: selectedPlan.currency })} • {selectedPlan.duration_days} days
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 140, padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 4 }}>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.muted }}>AUTO VALIDITY (EST.)</Text>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: colors.ink }}>
                            Start: {estimatedStartDate}
                          </Text>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: colors.ink }}>
                            End: {estimatedEndDate}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10, backgroundColor: "rgba(0, 122, 255, 0.08)", borderWidth: 1, borderColor: "rgba(0, 122, 255, 0.25)" }}>
                        <Ionicons name="lock-closed-outline" size={16} color="#007AFF" />
                        <Text style={{ flex: 1, fontSize: 12, color: colors.ink }}>
                          After signing up you can log in right away to complete payment. Workouts, Nutrition, and Attendance stay locked until gym owner or reception approval.
                        </Text>
                      </View>

                      {invite.invitation_type === "existing_member" ? (
                        <>
                          {receiptScanNotice ? (
                            <NoticeBanner message={receiptScanNotice} tone="info" />
                          ) : null}

                          <View style={{ gap: 8, marginTop: 2 }}>
                            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.ink }}>Payment Receipt or Proof (Optional)</Text>
                            <View style={{ flexDirection: "row", gap: 12 }}>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  setHasReceipt(true);
                                  setReceiptUrl("https://example.com/receipt-placeholder.png");
                                }}
                                style={{
                                  flex: 1,
                                  paddingVertical: 12,
                                  paddingHorizontal: 16,
                                  borderRadius: 8,
                                  borderWidth: 1,
                                  borderColor: hasReceipt ? colors.primary : colors.border,
                                  backgroundColor: hasReceipt ? colors.primarySoft : colors.surface,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexDirection: "row",
                                  gap: 8,
                                }}
                              >
                                <Ionicons name="receipt-outline" size={18} color={hasReceipt ? colors.primary : colors.muted} />
                                <Text style={{ fontSize: 13, fontWeight: hasReceipt ? "700" : "500", color: hasReceipt ? colors.primary : colors.ink }}>
                                  {hasReceipt ? "Receipt Attached" : "Attach Receipt"}
                                </Text>
                              </Pressable>

                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  setHasReceipt(false);
                                  setReceiptUrl(null);
                                }}
                                style={{
                                  flex: 1,
                                  paddingVertical: 12,
                                  paddingHorizontal: 16,
                                  borderRadius: 8,
                                  borderWidth: 1,
                                  borderColor: !hasReceipt ? colors.warning : colors.border,
                                  backgroundColor: !hasReceipt ? colors.card : colors.surface,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexDirection: "row",
                                  gap: 8,
                                }}
                              >
                                <Ionicons name="help-circle-outline" size={18} color={!hasReceipt ? colors.warning : colors.muted} />
                                <Text style={{ fontSize: 13, fontWeight: !hasReceipt ? "700" : "500", color: !hasReceipt ? colors.ink : colors.muted }}>
                                  Pay at Gym / Later
                                </Text>
                              </Pressable>
                            </View>
                          </View>

                          <FormTextField
                            label="Additional Notes for Gym Front Desk (optional)"
                            value={memberNotes}
                            onChangeText={setMemberNotes}
                            placeholder="e.g. Starting tomorrow morning / paying via UPI"
                            leftIcon="chatbubble-outline"
                          />
                        </>
                      ) : null}
                    </View>
                  ) : null}

                  <NoticeBanner message={formError} tone="error" />
                  <PrimaryButton
                    title={invite.role === "member" ? "Create Account & Request Approval" : "Create account"}
                    icon={invite.role === "member" ? "shield-checkmark-outline" : "person-add-outline"}
                    loading={registration.isPending}
                    onPress={() => registration.mutate()}
                  />
                </View>
              ) : null}
            </View>
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Login")}><Text style={styles.signIn}>Already registered? Sign in</Text></Pressable>
          </View>
        </Screen>
      );
    }
  }
}
