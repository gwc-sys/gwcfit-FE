export type RoleName =
  | "super_admin"
  | "gym_owner"
  | "trainer"
  | "receptionist"
  | "member";

export type JoinableRoleName = Extract<RoleName, "trainer" | "receptionist" | "member">;
export type ManagedUserRole = Extract<RoleName, "gym_owner" | "trainer" | "receptionist" | "member">;
export type UserStatus = "active" | "inactive";

export type PermissionCode =
  | "manage_gyms"
  | "manage_subscriptions"
  | "manage_platform_settings"
  | "view_platform_analytics"
  | "manage_members"
  | "manage_trainers"
  | "manage_payments"
  | "manage_attendance"
  | "scan_attendance"
  | "manage_workouts"
  | "manage_diet_plans"
  | "manage_reports"
  | "manage_staff"
  | "manage_membership_plans"
  | "configure_gym"
  | "view_own_profile";

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
};

export type PlanRestrictionReason =
  | "member_plan_expired"
  | "member_pending_approval"
  | "gym_plan_expired"
  | "gym_plan_unpaid";

export type AuthUser = {
  id: string;
  gym_id: string | null;
  gym_name?: string | null;
  email: string;
  full_name: string;
  role: RoleName;
  permissions: PermissionCode[];
  phone?: string | null;
  is_email_verified?: boolean;
  profile?: Record<string, any>;
  access_restricted?: boolean;
  restriction_reason?: PlanRestrictionReason | null;
  plan_expiry_date?: string | null;
};

export type SecurityEvent = {
  id: string;
  action: string;
  created_at: string;
  ip_address?: string | null;
  user_agent?: string | null;
  device_name?: string | null;
  is_current: boolean;
  status: string;
};

export type NotificationPreferenceItem = {
  category: string;
  channel: string;
  enabled: boolean;
  consent_at?: string | null;
  consent_version?: string | null;
  quiet_start?: string | null;
  quiet_end?: string | null;
  timezone?: string | null;
};

export type GymSoftwareInvoice = {
  invoice_number: string;
  period: string;
  issued_at: string;
  amount_cents: number;
  currency: string;
  status?: string;
  due_date?: string | null;
  paid_at?: string | null;
  notes?: string | null;
  pdf_url?: string | null;
};

export type GymPendingRenewalRequest = {
  ticket_id: string;
  plan_id: string;
  plan_name: string;
  amount_cents: number;
  currency: string;
  billing_period?: string | null;
  payment_reference?: string | null;
  note?: string | null;
  status: string;
  requested_at: string;
};

export type GymSoftwareSubscription = {
  id?: string | null;
  plan_name: string;
  tier_slug: string;
  status: string;
  amount_cents: number;
  currency: string;
  billing_period?: string | null;
  trial_started_at?: string | null;
  current_period_ends_at?: string | null;
  dues_cents: number;
  invoices: GymSoftwareInvoice[];
  pending_renewal_request?: GymPendingRenewalRequest | null;
};

export type GymSubscriptionRenewalPayload = {
  platform_plan_id: string;
  payment_reference?: string;
  note?: string;
};

export type GymSubscriptionRenewalResponse = {
  ticket_id: string;
  plan_id: string;
  plan_name: string;
  amount_cents: number;
  currency: string;
  payment_reference?: string | null;
  status: string;
  requested_at: string;
  message: string;
};

export type GymSupportTicket = {
  id: string;
  category: string;
  summary: string;
  description: string;
  status: string;
  created_at: string;
  admin_reply?: string | null;
  replied_at?: string | null;
};

export type AuthResponse = {
  user: AuthUser;
  tokens: TokenPair;
};

export type InquiryOnboardingStage =
  | "not_invited"
  | "invitation_sent"
  | "claim_pending"
  | "claim_clarification"
  | "claim_rejected"
  | "joined";

export type MemberInquiry = {
  id: string;
  gym_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  message: string | null;
  primary_goal?: string | null;
  preferred_contact_time?: string | null;
  interested_plan_id?: string | null;
  source?: string;
  status: "new" | "contacted" | "closed";
  created_at: string;
  updated_at: string;
  is_active: boolean;
  invitation_sent?: boolean;
  invitation_id?: string | null;
  invitation_status?: string | null;
  invitation_sent_at?: string | null;
  invitation_expires_at?: string | null;
  claim_id?: string | null;
  claim_status?: string | null;
  claim_submitted_at?: string | null;
  member_id?: string | null;
  member_joined?: boolean;
  member_joined_at?: string | null;
  onboarding_stage?: InquiryOnboardingStage;
};

export type MemberInquiryCount = { count: number };

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  channel: string;
  read_at: string | null;
  created_at: string;
  status: "read" | "unread";
  gym_name?: string | null;
  category?: string;
  important?: boolean;
  route?: string | null;
  resource_id?: string | null;
};

export type PlatformPlan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number | null;
  currency: string;
  billing_period: string | null;
  member_limit: string;
  features: string[];
  cta_label: string;
  trial_days: number;
  is_popular: boolean;
  display_order: number;
  is_active: boolean;
};

export type GymOption = {
  id: string;
  name: string;
};

export type MessageResponse = {
  message: string;
};

export type JsonObject = Record<string, unknown>;

export type EnterpriseRead = {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  is_active: boolean;
};

export type LoginPayload = {
  email: string;
  password: string;
};

export type OwnerRegistrationPayload = {
  gym_name: string;
  full_name: string;
  email: string;
  password: string;
  phone?: string;
  invitation_token?: string | null;
};

export type GymUserRegistrationPayload = {
  gym_id?: string | null;
  gym_name?: string;
  full_name: string;
  email: string;
  phone?: string | null;
  password: string;
  role?: JoinableRoleName;
  invitation_token?: string | null;
  membership_plan_id?: string | null;
};

export type InvitationStatus = "active" | "used" | "revoked" | "expired";

export type Invitation = {
  id: string;
  gym_id: string | null;
  gym_name: string | null;
  role: Exclude<RoleName, "super_admin">;
  email: string | null;
  phone?: string | null;
  invited_name?: string | null;
  invitation_type?: string | null;
  existing_member_id?: string | null;
  status: InvitationStatus;
  expires_at: string;
  use_count: number;
  max_uses: number;
  created_at: string;
  created_by: string | null;
  used_at: string | null;
  used_by: string | null;
  token: string | null;
};

export type InvitationCreated = Invitation & { token: string };

export type InvitationPlanItem = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  currency: string;
  duration_days: number;
};

export type InvitationValidation = {
  valid: true;
  role: Exclude<RoleName, "super_admin">;
  gym_id: string | null;
  gym_name: string | null;
  email: string | null;
  phone?: string | null;
  invited_name?: string | null;
  invitation_type?: string;
  expires_at: string;
  plans?: InvitationPlanItem[];
};

export type InvitationCreatePayload = {
  role: Exclude<RoleName, "super_admin">;
  email?: string;
  expires_in_hours?: number;
};

export type ForgotPasswordPayload = {
  email: string;
};

export type ForgotPasswordResponse = {
  message: string;
  reset_token: string | null;
};

export type ResetPasswordPayload = {
  token: string;
  new_password: string;
};

export type ChangePasswordPayload = {
  old_password: string;
  new_password: string;
};

export type VerifyEmailPayload = {
  token: string;
};

export type GymAdminCreatePayload = {
  gym_name: string;
  gym_email?: string | null;
  gym_phone?: string | null;
  gym_address?: string | null;
  gym_timezone?: string;
  admin_full_name: string;
  admin_email: string;
  admin_password: string;
  admin_phone?: string | null;
};

export type GymAdmin = {
  id: string;
  gym_id: string;
  gym_name?: string | null;
  email: string;
  full_name: string;
  role: "gym_owner";
  phone?: string | null;
  is_active: boolean;
};

export type GymAdminCreateResponse = {
  gym: Gym;
  gym_admin: GymAdmin;
};

export type DashboardStats = {
  active_members: number;
  trainers: number;
  checkins_today: number;
  revenue_cents_this_month: number;
};

export type Gym = EnterpriseRead & {
  name: string;
  code: string;
  status: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  timezone: string;
  settings: Record<string, unknown>;
};

export type GymUser = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  email: string;
  full_name: string;
  role: JoinableRoleName;
  phone?: string | null;
  is_email_verified: boolean;
};

export type ManagedUser = EnterpriseRead & {
  gym_id: string | null;
  gym_name?: string | null;
  name: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role: ManagedUserRole;
  status: UserStatus;
};

export type UserRoleCounts = {
  total: number;
  member: number;
  trainer: number;
  receptionist: number;
  gym_owner: number;
};

export type UserCreatePayload = {
  name: string;
  email: string;
  password: string;
  phone?: string | null;
  role: ManagedUserRole;
  gym_id?: string | null;
  status?: UserStatus;
};

export type UserUpdatePayload = {
  name?: string;
  email?: string;
  password?: string;
  phone?: string | null;
  role?: ManagedUserRole;
  gym_id?: string | null;
  status?: UserStatus;
};

export type GymCreatePayload = {
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  timezone?: string;
};

export type GymUpdatePayload = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  timezone?: string | null;
  settings?: JsonObject | null;
};

export type GymProfileFieldDiff = {
  field: string;
  label: string;
  current_value?: unknown;
  requested_value?: unknown;
};

export type GymProfileChangeRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "superseded";

export type GymProfileChangeRequest = {
  id: string;
  gym_id: string;
  status: GymProfileChangeRequestStatus;
  requested_by: string;
  requested_by_name: string;
  requested_by_role: string;
  requested_at: string;
  note?: string | null;
  proposed_data: JsonObject;
  changes: GymProfileFieldDiff[];
  reviewed_by?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
};

export type GymProfileChangeRequestPayload = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  timezone?: string | null;
  settings?: JsonObject | null;
  note?: string | null;
};

export type GymProfileChangeDecisionResponse = {
  request: GymProfileChangeRequest;
  gym: Gym;
};

export type Member = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  user_id: string | null;
  user_name?: string | null;
  trainer_id: string | null;
  trainer_name?: string | null;
  membership_plan_id: string | null;
  membership_plan_name?: string | null;
  member_name?: string | null;
  member_code: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  gender?: "Male" | "Female" | string | null;
  status: string;
  joined_at: string;
  membership_starts_at: string | null;
  membership_ends_at: string | null;
  emergency_contact: Record<string, unknown>;
  extra_data: Record<string, unknown>;
};

export type MemberCreatePayload = {
  member_code: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  gender?: "Male" | "Female" | string | null;
  status?: string;
  trainer_id?: string | null;
  membership_plan_id?: string | null;
  joined_at?: string;
  membership_starts_at?: string | null;
  membership_ends_at?: string | null;
  emergency_contact?: Record<string, unknown>;
  extra_data?: Record<string, unknown>;
};

export type MemberUpdatePayload = {
  first_name?: string;
  last_name?: string;
  email?: string | null;
  phone?: string | null;
  gender?: "Male" | "Female" | string | null;
  status?: string;
  trainer_id?: string | null;
  membership_plan_id?: string | null;
  membership_starts_at?: string | null;
  membership_ends_at?: string | null;
  emergency_contact?: Record<string, unknown>;
  extra_data?: Record<string, unknown>;
};

export type Trainer = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  user_id: string | null;
  user_name?: string | null;
  trainer_name?: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  bio: string | null;
  specialties: string[];
  hourly_rate_cents: number;
  commission_rate: number;
  extra_data: JsonObject;
  average_rating: number;
  total_reviews: number;
};

export type TrainerRatingSummary = {
  average_rating: number;
  total_reviews: number;
  star_distribution: Record<number, number>;
  reviews: Array<{
    id: string;
    member_id: string;
    member_name: string;
    review_month: string;
    rating: number;
    feedback_option?: string | null;
    feedback_text?: string | null;
    owner_reply?: string | null;
    replied_at?: string | null;
    created_at: string;
    updated_at: string;
  }>;
};

export type GymFeedbackSummary = {
  average_rating: number;
  total_reviews: number;
  star_distribution: Record<number, number>;
  reviews: Array<{ id: string; member_id: string; member_name: string; review_month: string; rating: number; feedback_text?: string | null; created_at: string; updated_at: string }>;
};

export type ManagedReview = {
  id: string; review_type: "gym" | "trainer"; member_id: string; member_name: string;
  trainer_id?: string | null; trainer_name?: string | null; review_month: string; rating: number;
  feedback?: string | null; owner_reply?: string | null; replied_at?: string | null;
  created_at: string; updated_at: string;
};

export type RatingsDashboard = {
  gym_average_rating: number; gym_total_reviews: number; combined_average_rating: number;
  total_reviews: number; response_rate: number; gym_distribution: Record<number, number>;
  trends: Array<{ period: string; gym_rating: number; trainer_rating: number; review_count: number }>;
  trainers: Array<{ trainer_id: string; trainer_name: string; average_rating: number; total_reviews: number }>;
  reviews: ManagedReview[];
};

export type TrainerCreatePayload = {
  full_name: string;
  email?: string | null;
  phone?: string | null;
  bio?: string | null;
  specialties?: string[];
  hourly_rate_cents?: number;
  commission_rate?: number;
  user_id?: string | null;
  extra_data?: JsonObject;
};

export type TrainerUpdatePayload = {
  full_name?: string;
  email?: string | null;
  phone?: string | null;
  bio?: string | null;
  specialties?: string[] | null;
  hourly_rate_cents?: number | null;
  commission_rate?: number | null;
  extra_data?: JsonObject | null;
};

export type TrainerSelfUpdatePayload = {
  phone?: string | null;
  bio?: string | null;
  specialties?: string[] | null;
};

export type AttendanceSource = "nfc" | "qr_code" | "barcode" | "manual" | "offline_sync";

export type AttendanceVerificationMethod =
  | "nfc_hce_apdu"
  | "qr_member_pass"
  | "qr_gym_session"
  | "legacy_daily_qr"
  | "legacy_member_qr"
  | "manual_desk"
  | "member_self";

export type AttendanceActionHint = "auto" | "check_in" | "check_out";
export type AttendanceKeyProtectionLevel =
  | "strongbox"
  | "tee"
  | "secure_enclave"
  | "keychain_software"
  | "software"
  | "unknown";

export type Attendance = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  member_id: string;
  member_name?: string | null;
  trainer_id: string | null;
  trainer_name?: string | null;
  check_in_at: string;
  check_out_at: string | null;
  source: AttendanceSource;
  verification_method?: AttendanceVerificationMethod | string | null;
  credential_id?: string | null;
  reader_device_id?: string | null;
  notes: string | null;
  device_payload: JsonObject;
};

export type AttendancePolicy = {
  nfc_enabled: boolean;
  qr_enabled: boolean;
  qr_ttl_seconds: number;
  nfc_challenge_ttl_seconds: number;
  require_authorized_reader: boolean;
  notify_member_on_checkin: boolean;
  notify_staff_on_checkin: boolean;
  allow_legacy_daily_qr: boolean;
  allow_member_self_checkin: boolean;
};

export type AttendancePolicyUpdatePayload = Partial<AttendancePolicy>;

export type AttendanceCapabilities = {
  gym_id: string;
  gym_name: string;
  gym_timezone: string;
  protocol_version: number;
  nfc_aid: string;
  supported_key_algorithms: string[];
  policy: AttendancePolicy;
  caller_role: RoleName;
  can_manage_attendance: boolean;
  can_scan_attendance: boolean;
  can_configure_gym: boolean;
  can_enroll_own_credential: boolean;
  ios_hce_note: string;
};

export type DeviceCredential = EnterpriseRead & {
  gym_id: string;
  user_id: string;
  member_id?: string | null;
  device_label: string;
  platform: "android" | "ios" | string;
  os_version?: string | null;
  key_algorithm: string;
  public_key_sha256: string;
  key_protection_level: AttendanceKeyProtectionLevel | string;
  nfc_presentment_capable: boolean;
  status: "active" | "revoked" | "replaced" | string;
  last_counter: number;
  enrolled_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
};

export type DeviceCredentialEnrollPayload = {
  device_identifier: string;
  device_label: string;
  platform: "android" | "ios";
  os_version?: string | null;
  public_key_spki_b64: string;
  key_protection_level: AttendanceKeyProtectionLevel;
  nfc_presentment_capable: boolean;
  replace_credential_id?: string | null;
  proof_nonce?: string | null;
  proof_signature_b64?: string | null;
};

export type ReaderDevice = EnterpriseRead & {
  gym_id: string;
  authorized_by_user_id?: string | null;
  assigned_user_id?: string | null;
  device_label: string;
  platform: "android" | "ios" | "web" | string;
  supports_nfc_reader: boolean;
  supports_qr_scanner: boolean;
  status: "active" | "pending" | "revoked" | string;
  authorized_at?: string | null;
  last_seen_at?: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
};

export type ReaderDeviceRegisterPayload = {
  device_identifier: string;
  device_label: string;
  platform: "android" | "ios" | "web";
  supports_nfc_reader: boolean;
  supports_qr_scanner: boolean;
};

export type NfcChallenge = {
  challenge_id: string;
  gym_id: string;
  session_id: string;
  reader_device_id?: string | null;
  protocol_version: number;
  nfc_aid: string;
  action_hint: AttendanceActionHint | string;
  action_code: 0 | 1 | 2;
  nonce_b64: string;
  reader_context_hash_hex: string;
  expires_at: string;
  expires_at_epoch_sec: number;
  ttl_seconds: number;
};

export type NfcVerifyPayload = {
  challenge_id: string;
  credential_id: string;
  protocol_version: number;
  action_code: number;
  counter: number;
  signature_raw_b64: string;
  reader_device_id?: string | null;
  device_identifier?: string | null;
  rf_exchange_ms?: number | null;
};

export type QrTokenMode = "member_pass" | "gym_session";

export type QrIssueResponse = {
  token: string;
  qr_token_id: string;
  mode: QrTokenMode | string;
  action_hint: AttendanceActionHint | string;
  gym_id: string;
  gym_name: string;
  expires_at: string;
  expires_in_seconds: number;
};

export type QrTokenStatus = {
  qr_token_id: string;
  status: "active" | "redeemed" | "expired" | "revoked" | string;
  mode: QrTokenMode | string;
  expires_at: string;
  redeemed_at?: string | null;
  attendance_id?: string | null;
  member_name?: string | null;
  action?: "check_in" | "check_out" | null;
};

export type AttendanceVerificationResult = {
  attendance: Attendance;
  action: "check_in" | "check_out";
  verification_method: AttendanceVerificationMethod | string;
  idempotent_replay: boolean;
  member_name?: string | null;
  membership_plan_name?: string | null;
  message: string;
};

export type VerificationAttempt = {
  id: string;
  method: string;
  outcome: string;
  failure_code?: string | null;
  rf_exchange_ms?: number | null;
  created_at: string;
  details: JsonObject;
};

export type AttendanceTransaction = {
  attendance: Attendance;
  attempts: VerificationAttempt[];
};

export type AttendanceMethodBreakdown = {
  days: number;
  total: number;
  nfc: number;
  qr_code: number;
  manual: number;
  other: number;
  rejected_attempts: number;
  by_verification_method: Record<string, number>;
};

export type DailyAttendanceQr = { token: string; gym_id: string; gym_name: string; attendance_date: string; expires_at: string };
export type DailyAttendanceStats = { attendance_date: string; daily_visit_limit: number; total_check_ins: number; total_check_outs: number; currently_checked_in: number; members_at_limit?: number; checked_in_members: Attendance[] };

export type AttendanceCreatePayload = {
  member_id: string;
  trainer_id?: string | null;
  check_in_at: string;
  check_out_at?: string | null;
  source?: AttendanceSource;
  notes?: string | null;
  device_payload?: JsonObject;
};

export type AttendanceUpdatePayload = {
  trainer_id?: string | null;
  check_out_at?: string | null;
  source?: AttendanceSource | null;
  notes?: string | null;
  device_payload?: JsonObject | null;
};

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export type Payment = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  member_id: string;
  member_name?: string | null;
  membership_plan_id: string | null;
  membership_plan_name?: string | null;
  amount_cents: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  provider_reference: string | null;
  paid_at: string | null;
  extra_data: JsonObject;
};

export type PaymentCreatePayload = {
  member_id: string;
  membership_plan_id?: string | null;
  amount_cents: number;
  currency?: string;
  method: string;
  status?: PaymentStatus;
  provider_reference?: string | null;
  paid_at?: string | null;
  extra_data?: JsonObject;
};

export type PaymentUpdatePayload = {
  membership_plan_id?: string | null;
  amount_cents?: number | null;
  currency?: string | null;
  method?: string | null;
  status?: PaymentStatus | null;
  provider_reference?: string | null;
  paid_at?: string | null;
  extra_data?: JsonObject | null;
};

export type MembershipPlan = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  name: string;
  description: string | null;
  daily_visit_limit?: number;
  duration_days: number;
  price_cents: number;
  currency: string;
  features: string[];
};

export type MembershipPlanCreatePayload = {
  name: string;
  description?: string | null;
  daily_visit_limit?: number;
  duration_days: number;
  price_cents: number;
  currency?: string;
  features?: string[];
};

export type MembershipPlanUpdatePayload = {
  name?: string;
  description?: string | null;
  daily_visit_limit?: number | null;
  duration_days?: number | null;
  price_cents?: number | null;
  currency?: string | null;
  features?: string[] | null;
};

export type WorkoutPlan = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  member_id: string;
  member_name?: string | null;
  trainer_id: string | null;
  trainer_name?: string | null;
  title: string;
  goal: string;
  level: string;
  starts_at: string | null;
  ends_at: string | null;
  sessions: JsonObject[];
};

export type WorkoutPlanCreatePayload = {
  member_id: string;
  trainer_id?: string | null;
  title: string;
  goal: string;
  level: string;
  starts_at?: string | null;
  ends_at?: string | null;
  sessions?: JsonObject[];
};

export type WorkoutPlanUpdatePayload = {
  trainer_id?: string | null;
  title?: string;
  goal?: string;
  level?: string;
  starts_at?: string | null;
  ends_at?: string | null;
  sessions?: JsonObject[] | null;
};

export type WeekdayName =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

export type DefaultWorkoutExercise = {
  slug: string;
  name: string;
  group: string;
  sets: number;
  reps: string;
  rest: string;
  equipment: string;
  focus: string;
};

export type DefaultWorkoutTemplate = {
  key: string;
  title: string;
  category: string;
  goal: string;
  level: string;
  duration_minutes: number;
  trainer_notes: string;
  exercise_count: number;
  default_days: string[];
  program_keys: string[];
  exercises: DefaultWorkoutExercise[];
};

export type DefaultWeeklyProgramTemplate = {
  program_key: "body_part_1x" | "ppl_2x" | "upper_lower_2x" | "full_body_3x";
  name: string;
  subtitle: string;
  repeat_frequency_label: string;
  sessions_per_week: number;
  recommended_for: string;
  workout_types: string[];
  schedule_by_day: Record<string, string | null>;
};

export type DefaultWorkoutCatalog = {
  workouts: DefaultWorkoutTemplate[];
  programs: DefaultWeeklyProgramTemplate[];
  weekdays: WeekdayName[];
};

export type DayWiseWorkoutAssignPayload = {
  member_id: string;
  trainer_id?: string | null;
  workout_key: string;
  days?: WeekdayName[];
  specific_dates?: string[];
  title?: string | null;
  level?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  notes?: string | null;
};

export type WeeklyProgramAssignPayload = {
  member_id: string;
  trainer_id?: string | null;
  program_key: "body_part_1x" | "ppl_2x" | "upper_lower_2x" | "full_body_3x";
  starts_at?: string | null;
  ends_at?: string | null;
};

export type DietPlan = EnterpriseRead & {
  gym_id: string;
  gym_name?: string | null;
  member_id: string;
  member_name?: string | null;
  trainer_id: string | null;
  trainer_name?: string | null;
  title: string;
  category: "Weight Loss" | "Muscle Gain" | "Maintenance" | "Medical" | "Custom";
  calories_per_day: number;
  starts_at: string | null;
  ends_at: string | null;
  meals: JsonObject[];
};

export type DietPlanCreatePayload = {
  member_id: string;
  trainer_id?: string | null;
  title: string;
  category: "Weight Loss" | "Muscle Gain" | "Maintenance" | "Medical" | "Custom";
  calories_per_day: number;
  starts_at?: string | null;
  ends_at?: string | null;
  meals?: JsonObject[];
};

export type DietPlanUpdatePayload = {
  trainer_id?: string | null;
  title?: string;
  category?: "Weight Loss" | "Muscle Gain" | "Maintenance" | "Medical" | "Custom";
  calories_per_day?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  meals?: JsonObject[] | null;
};

export type ExistingMemberClaimStatus = "pending_review" | "clarification_requested" | "approved" | "rejected";

export type ExistingMemberClaim = {
  id: string;
  gym_id: string;
  gym_name?: string | null;
  invitation_id: string;
  user_id: string | null;
  member_id: string | null;
  claimed_name: string;
  claimed_phone: string;
  claimed_email: string | null;
  membership_plan_id: string | null;
  membership_plan_name?: string | null;
  original_join_date: string;
  claimed_expiry_date: string;
  amount_paid_cents: number;
  currency: string;
  has_receipt: boolean;
  receipt_url: string | null;
  extracted_data: Record<string, unknown>;
  member_notes: string | null;
  status: ExistingMemberClaimStatus;
  clarification_notes: string | null;
  rejection_reason: string | null;
  verified_plan_id: string | null;
  verified_plan_name?: string | null;
  verified_join_date: string | null;
  verified_expiry_date: string | null;
  verified_amount_cents: number | null;
  reviewed_by: string | null;
  reviewer_name?: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

