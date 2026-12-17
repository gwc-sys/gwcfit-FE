import type { JsonObject } from "./saas";

export type MemberStatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export type MemberProfile = {
  member_uuid: string;
  member_name: string;
  member_code: string;
  email: string | null;
  phone: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  address?: string | null;
  emergency_contact: JsonObject;
  height?: number | null;
  weight?: number | null;
  bmi?: number | null;
  fitness_goal?: string | null;
  medical_conditions?: string | string[] | null;
  profile_photo?: string | null;
  trainer_uuid?: string | null;
  trainer_name?: string | null;
  gym_uuid: string;
  gym_name?: string | null;
  membership_plan_uuid?: string | null;
  membership_plan_name?: string | null;
  membership_status: string;
  workout_source?: "trainer" | "default" | string | null;
  active_workout_program_name?: string | null;
  today_workout_title?: string | null;
  weekly_workout_repeat_rule?: string | null;
};

export type MemberProfileUpdate = {
  phone?: string | null;
  gender?: "Male" | "Female" | string | null;
  address?: string | null;
  emergency_contact?: JsonObject | null;
  height?: number | null;
  weight?: number | null;
  fitness_goal?: string | null;
  profile_photo?: string | null;
};

export type MemberMembershipHistoryItem = {
  membership_uuid: string;
  membership_plan_uuid?: string | null;
  membership_plan_name?: string | null;
  start_date?: string | null;
  expiry_date?: string | null;
  status: string;
  amount_cents?: number | null;
  currency?: string | null;
  paid_at?: string | null;
};

export type MemberMembership = {
  membership_uuid: string;
  member_uuid: string;
  member_name: string;
  gym_uuid: string;
  gym_name?: string | null;
  membership_plan_uuid?: string | null;
  membership_plan_name?: string | null;
  plan_description?: string | null;
  plan_daily_visit_limit?: number | null;
  plan_price_cents: number;
  plan_currency: string;
  plan_duration_days?: number | null;
  start_date?: string | null;
  expiry_date?: string | null;
  status: string;
  days_remaining: number;
  renewal_reminder: string;
  benefits: string[];
  available_plans?: Array<{
    plan_uuid: string;
    name: string;
    description?: string | null;
    daily_visit_limit?: number;
    duration_days: number;
    price_cents: number;
    currency: string;
    benefits: string[];
  }>;
  history: MemberMembershipHistoryItem[];
};

export type MemberPayment = {
  payment_uuid: string;
  gym_uuid: string;
  gym_name?: string | null;
  member_uuid: string;
  member_name: string;
  membership_plan_uuid?: string | null;
  membership_plan_name?: string | null;
  amount_cents: number;
  paid_amount_cents: number;
  due_amount_cents: number;
  currency: string;
  payment_method: string;
  payment_date?: string | null;
  invoice_number?: string | null;
  receipt_url?: string | null;
  status: "paid" | "pending" | "failed" | "refunded" | "overdue" | string;
};

export type MemberAttendance = {
  attendance_uuid: string;
  gym_uuid: string;
  gym_name?: string | null;
  member_uuid: string;
  member_name: string;
  trainer_uuid?: string | null;
  trainer_name?: string | null;
  check_in_at: string;
  check_out_at?: string | null;
  source: string;
  verification_method?: string | null;
  status: string;
  notes?: string | null;
};

export type MemberAttendanceSummary = {
    today_status: string;
    today_visit_count: number;
    daily_visit_limit: number;
    can_check_in: boolean;
  can_check_out: boolean;
  monthly_attendance_count: number;
  attendance_percentage: number;
  missed_days: number;
  history: MemberAttendance[];
};

export type MemberAttendanceQrToken = {
  token: string;
  action: "check_in" | "check_out";
  expires_in_seconds: number;
};

export type MemberExercise = {
  name?: string;
  exercise_name?: string;
  category?: string;
  sets?: number | string;
  reps?: number | string;
  weight?: number | string;
  rest_time?: string;
  notes?: string;
  video_url?: string;
  image_url?: string;
  completed?: boolean;
};

export type MemberWorkout = {
  workout_plan_uuid: string;
  workout_plan_name: string;
  gym_uuid: string;
  gym_name?: string | null;
  member_uuid: string;
  member_name: string;
  trainer_uuid?: string | null;
  trainer_name?: string | null;
  goal: string;
  level: string;
  starts_at?: string | null;
  ends_at?: string | null;
  today_workout?: JsonObject | null;
  weekly_plan: JsonObject[];
  sessions: JsonObject[];
  completion_status: string;
  category?: string | null;
  completed_workouts: number;
  missed_workouts: number;
  weekly_consistency: number;
  is_assigned_today?: boolean;
  completed_today?: boolean;
  today_duration_minutes?: number;
  today_completed_duration_minutes?: number;
  today_calories_kcal?: number;
  today_completed_calories_kcal?: number;
  monthly_consistency?: number;
  monthly_completed_days?: number;
  monthly_target_days?: number;
  monthly_month_label?: string | null;
  personal_records: JsonObject[];
  trainer_notes?: string | null;
  is_default_plan?: boolean;
  workout_source?: "trainer" | "default" | string;
  workout_type?: string | null;
  program_key?: DefaultWorkoutProgramKey | string | null;
  program_name?: string | null;
  scheduled_days?: string[];
  weekly_frequency?: number;
  completed_this_week?: number;
  cycle_completed_sessions?: number;
  cycle_total_sessions?: number;
  cycle_completed_weeks?: number;
  repeat_summary?: string | null;
  warmup?: MemberWorkoutWarmup | null;
};

export type MemberWorkoutWarmupFormulaStep = {
  step: string;
  title: string;
  duration: string;
  description: string;
  svg_icon: string;
};

export type MemberWorkoutWarmupExercise = {
  name: string;
  phase: "Raise" | "Mobilize & Activate" | "Rehearse" | string;
  prescription: string;
  cue: string;
  slug: string;
  gender?: string;
  image?: string;
  svg_icon: string;
  duration_seconds?: number;
};

export type MemberWorkoutWarmup = {
  profile_key: "upper_body" | "lower_body" | "cardio" | "full_body" | "core" | "sports" | string;
  title: string;
  workout_match_label: string;
  focus_areas: string;
  duration_minutes: number;
  svg_icon: string;
  formula_steps: MemberWorkoutWarmupFormulaStep[];
  exercises: MemberWorkoutWarmupExercise[];
};

export type DefaultWorkoutProgramKey =
  | "body_part_1x"
  | "ppl_2x"
  | "upper_lower_2x"
  | "full_body_3x";

export type DefaultWorkoutDaySlot = {
  workout_date?: string | null;
  date_label?: string | null;
  day: string;
  short_day: string;
  source?: "trainer" | "default" | "rest" | "expired";
  assignment_scope?: "date" | "week" | "recurring" | "default" | "rest" | "expired";
  is_rest_day: boolean;
  is_today: boolean;
  is_past?: boolean;
  is_subscription_valid?: boolean;
  workout_key?: string | null;
  workout_plan_uuid?: string | null;
  workout_title: string;
  focus: string;
  trainer_name?: string | null;
  duration_minutes: number;
  weekly_frequency: number;
  occurrence_index: number;
  completed_this_week: boolean;
};

export type UpcomingWorkoutDaySlot = {
  workout_date: string;
  day: string;
  short_day: string;
  date_label: string;
  relative_label?: string | null;
  week_index: number;
  week_label: string;
  source: "trainer" | "default" | "rest";
  assignment_scope?: "date" | "week" | "recurring" | "default" | "rest";
  is_today: boolean;
  is_rest_day: boolean;
  is_subscription_valid: boolean;
  workout_key?: string | null;
  workout_plan_uuid?: string | null;
  workout_title: string;
  focus: string;
  trainer_name?: string | null;
  duration_minutes: number;
  exercise_count: number;
  completed: boolean;
};

export type DefaultWorkoutProgramOption = {
  program_key: DefaultWorkoutProgramKey;
  name: string;
  subtitle: string;
  repeat_frequency_label: string;
  sessions_per_week: number;
  workout_types: string[];
  recommended_for: string;
  is_selected: boolean;
  is_recommended: boolean;
};

export type MemberWorkoutScheduleOverview = {
  source: "trainer" | "default" | "hybrid";
  has_trainer_workouts: boolean;
  active_program_key?: DefaultWorkoutProgramKey | null;
  active_program_name?: string | null;
  selection_reason?: string | null;
  repeat_rule: string;
  week_offset?: number;
  max_week_offset?: number;
  week_start: string;
  week_end: string;
  next_repeat_date: string;
  subscription_start_date?: string | null;
  subscription_end_date?: string | null;
  subscription_status?: "active" | "upcoming" | "expired" | string;
  subscription_days_remaining?: number;
  completed_sessions_this_week: number;
  total_sessions_per_week: number;
  week_cycle_completed: boolean;
  completed_cycles_total: number;
  today_workout_uuid?: string | null;
  today_workout_title?: string | null;
  weekly_schedule: DefaultWorkoutDaySlot[];
  upcoming_days_total?: number;
  upcoming_trainer_days?: number;
  upcoming_default_days?: number;
  upcoming_days?: UpcomingWorkoutDaySlot[];
  available_programs: DefaultWorkoutProgramOption[];
};

export type MemberMeal = {
  food_id?: string;
  parent_food_id?: string;
  is_split_take?: boolean;
  split_part_index?: number;
  split_total_parts?: number;
  name?: string;
  food_name?: string;
  meal_name?: string;
  meal_type?: string;
  scheduled_time?: string;
  type?: string;
  quantity?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  day?: string;
  date?: string;
  notes?: string;
  completed?: boolean;
  alternatives?: Array<{
    food_name?: string;
    name?: string;
    quantity?: string;
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
  }>;
};

export type MemberMealPlan = {
  meal_plan_uuid: string;
  meal_plan_name: string;
  gym_uuid: string;
  gym_name?: string | null;
  member_uuid: string;
  member_name: string;
  trainer_uuid?: string | null;
  trainer_name?: string | null;
  calories_per_day: number;
  starts_at?: string | null;
  ends_at?: string | null;
  today_meal_plan?: JsonObject | null;
  meals: JsonObject[];
  water_target_ml?: number | null;
  water_intake_ml?: number;
  trainer_notes?: string | null;
  completion_status: string;
  category?: string | null;
  is_default_plan?: boolean;
  meal_source?: "trainer" | "default" | "personal" | string;
  target_date?: string | null;
  day_name?: string | null;
  matched_workout_title?: string | null;
  matched_workout_source?: "trainer" | "default" | "rest" | string | null;
  matched_workout_profile?: string | null;
  macro_split?: JsonObject | null;
  base_target_kcal?: number | null;
  active_burn_kcal?: number;
  total_target_kcal?: number | null;
  food_logged_kcal?: number;
  target_protein_g?: number | null;
  target_carbs_g?: number | null;
  target_fat_g?: number | null;
  macro_target_locked?: boolean;
};

export type MemberNutritionDaySlot = {
  date: string;
  day: string;
  short_day: string;
  date_label: string;
  is_today: boolean;
  is_selected: boolean;
  is_rest_day: boolean;
  workout_key?: string | null;
  workout_title: string;
  workout_source: "trainer" | "default" | "rest" | string;
  workout_profile: string;
  meal_source: "trainer" | "default" | "personal" | "none" | string;
  is_default_plan: boolean;
  assigned_trainer_name?: string | null;
  plan_source_label?: string | null;
  plan_source_description?: string | null;
  default_plan_dismissed?: boolean;
  removed_default_foods?: string[];
  completed_food_ids?: string[];
  total_intakes?: number;
  completed_intakes?: number;
  all_meals_completed?: boolean;
  reminder_settings?: NutritionReminderSettings;
  daily_schedule?: DailyScheduleSlot[];
  meal_plan_uuid: string;
  meal_plan_name: string;
  calories_target: number;
  water_target_ml: number;
  completed: boolean;
};

export type FoodSplitInput = {
  food_id: string;
  parts: number;
  times?: string[];
};

export type DailyScheduleSlot = {
  slot_id: string;
  kind: "meal" | "water";
  time: string;
  title: string;
  subtitle: string;
  food_id?: string | null;
  parent_food_id?: string | null;
  calories?: number | null;
  water_ml?: number | null;
  cumulative_water_ml?: number | null;
  is_split_take: boolean;
  split_part_index: number;
  split_total_parts: number;
  reminder_mode: "alarm" | "notification";
  reminder_enabled: boolean;
  status: "completed" | "due" | "missed" | "upcoming";
};

export type NutritionAlarmTone =
  | "pulse_alarm"
  | "morning_bell"
  | "gentle_chime"
  | "hydration_drop"
  | "custom";

export type NutritionReminderSettings = {
  enabled: boolean;
  wake_time: string;
  sleep_time: string;
  meal_reminders_enabled: boolean;
  meal_reminder_mode: "alarm" | "notification";
  water_reminders_enabled: boolean;
  water_reminder_mode: "alarm" | "notification";
  water_interval_minutes: number;
  alarm_tone: NutritionAlarmTone;
  custom_sound_id?: string | null;
  custom_sound_name?: string | null;
  custom_sound_mime?: string | null;
  custom_sound_url?: string | null;
  snooze_minutes: number;
  meal_time_overrides: Record<string, string>;
  water_custom_times: string[];
};

export type NutritionReminderSettingsUpdate = Partial<
  Omit<
    NutritionReminderSettings,
    "custom_sound_id" | "custom_sound_name" | "custom_sound_mime" | "custom_sound_url"
  >
>;

export type ReminderSoundUploadPayload = {
  filename: string;
  content_base64: string;
  mime_type?: string | null;
};

export type DueRemindersCheckResponse = {
  date: string;
  due_reminders: DailyScheduleSlot[];
  notifications_created: number;
};

export type MemberNutritionDaySummary = {
  date: string;
  day_name: string;
  date_label: string;
  is_today: boolean;
  meal_source: "trainer" | "default" | "personal" | "none" | string;
  is_default_plan: boolean;
  assigned_trainer_name?: string | null;
  plan_source_label?: string | null;
  plan_source_description?: string | null;
  default_plan_dismissed?: boolean;
  removed_default_foods?: string[];
  completed_food_ids?: string[];
  total_intakes?: number;
  completed_intakes?: number;
  all_meals_completed?: boolean;
  reminder_settings?: NutritionReminderSettings;
  daily_schedule?: DailyScheduleSlot[];
  matched_workout_key?: string | null;
  matched_workout_title: string;
  matched_workout_source: "trainer" | "default" | "rest" | string;
  matched_workout_profile: string;
  matched_workout_uuid?: string | null;
  is_rest_day: boolean;
  base_target_kcal: number;
  active_burn_kcal: number;
  effective_burn_kcal: number;
  total_target_kcal: number;
  food_logged_kcal: number;
  remaining_kcal: number;
  manual_calorie_offset: number;
  macro_split: JsonObject;
  target_protein_g: number;
  target_carbs_g: number;
  target_fat_g: number;
  logged_protein_g: number;
  logged_carbs_g: number;
  logged_fat_g: number;
  macro_target_locked: boolean;
  water_logged_ml: number;
  water_target_ml: number;
  workout_sessions_completed: number;
  pre_workout_tip?: string | null;
  post_workout_tip?: string | null;
  hydration_tip?: string | null;
  plans: MemberMealPlan[];
  weekly_schedule: MemberNutritionDaySlot[];
};

export type DefaultWorkoutMealTemplate = {
  workout_key: string;
  workout_title: string;
  workout_profile: string;
  title: string;
  category: string;
  focus: string;
  nutrition_goal: string;
  calories_per_day: number;
  water_target_ml: number;
  macro_split: JsonObject;
  target_protein_g: number;
  target_carbs_g: number;
  target_fat_g: number;
  pre_workout_tip: string;
  post_workout_tip: string;
  hydration_tip: string;
  meal_count: number;
  meals: JsonObject[];
};

export type DefaultMealCatalog = {
  workout_meal_plans: DefaultWorkoutMealTemplate[];
  weekdays: string[];
};

export type MemberGenerateMealPlanPayload = {
  workout_key?: string;
  target_date?: string;
  title?: string;
  calories_per_day?: number;
};

export type MemberNutritionLogUpdate = {
  target_date?: string;
  water_delta_ml?: number;
  water_logged_ml?: number;
  calories_delta_kcal?: number;
  food_logged_kcal?: number;
  protein_delta_g?: number;
  carbs_delta_g?: number;
  fat_delta_g?: number;
  remove_food_id?: string;
  restore_foods?: boolean;
  toggle_completed_food_id?: string;
  food_completed?: boolean;
  delete_completed_food_id?: string;
  split_food?: FoodSplitInput;
  unsplit_food_id?: string;
};

export type MemberMealPlanCreate = {
  title: string;
  calories_per_day: number;
  meals: JsonObject[];
};

export type MemberProgressLog = {
  progress_uuid: string;
  logged_at: string;
  weight?: number | null;
  bmi?: number | null;
  body_fat_percentage?: number | null;
  muscle_mass?: number | null;
  calories_burned?: number | null;
  measurements: JsonObject;
  photo_url?: string | null;
  goal_progress_percentage?: number | null;
  notes?: string | null;
};

export type MemberProgressLogCreate = Omit<MemberProgressLog, "progress_uuid" | "logged_at" | "measurements"> & {
  measurements?: JsonObject;
};

export type TrainerScheduleDay = {
  day: string;
  hours: string;
  active: boolean;
  slot: string;
};

export type MemberTrainer = {
  trainer_uuid: string;
  trainer_name: string;
  role?: string | null;
  qualifications?: string[];
  trainer_photo?: string | null;
  email?: string | null;
  phone?: string | null;
  specialization: string[];
  schedule: TrainerScheduleDay[];
  assigned_workout_plans: string[];
  assigned_meal_plans: string[];
  trainer_notes?: string | null;
  average_rating: number;
  total_reviews: number;
  active_clients: number;
  availability_status?: string | null;
  next_available_slot?: string | null;
};

export type TrainerFeedback = {
  id: string;
  trainer_id: string;
  review_month: string;
  rating: number;
  feedback_option?: string | null;
  feedback_text?: string | null;
  owner_reply?: string | null;
  replied_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type TrainerFeedbackPayload = Pick<TrainerFeedback, "rating"> & {
  feedback_option?: string | null;
  feedback_text?: string | null;
};

export type GymFeedback = {
  id: string;
  review_month: string;
  rating: number;
  feedback_text?: string | null;
  owner_reply?: string | null;
  replied_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type GymFeedbackPayload = Pick<GymFeedback, "rating"> & { feedback_text?: string | null };

export type MemberClass = {
  class_uuid: string;
  class_name: string;
  gym_uuid: string;
  gym_name?: string | null;
  trainer_uuid?: string | null;
  trainer_name?: string | null;
  date?: string | null;
  time?: string | null;
  duration_minutes?: number | null;
  capacity: number;
  available_seats: number;
  class_type: string;
  booking_status: string;
};

export type MemberNotification = {
  notification_uuid: string;
  title: string;
  body: string;
  notification_type: string;
  read_at?: string | null;
  created_at: string;
  status: string;
  payload: JsonObject;
};

export type MemberGoal = {
  goal_uuid: string;
  goal_name: string;
  target_weight?: number | null;
  target_date?: string | null;
  progress_percentage: number;
  workout_goal?: string | null;
  water_intake_goal?: number | null;
  attendance_goal?: number | null;
  calories_goal?: number | null;
  status: string;
  created_at: string;
  completed_at?: string | null;
};

export type MemberGoalCreate = Omit<MemberGoal, "goal_uuid" | "status" | "created_at" | "completed_at">;
export type MemberGoalUpdate = Partial<Omit<MemberGoal, "goal_uuid" | "created_at">>;

export type MemberReward = {
  reward_uuid: string;
  title: string;
  description?: string | null;
  points: number;
  badge?: string | null;
  status: string;
  challenge_type?: string | null;
  privacy_safe_rank?: number | null;
};

export type MemberBadge = {
  id: string;
  title: string;
  category: string;
  is_locked: boolean;
  theme_color: string;
  icon_name: string;
  description: string;
};

export type MemberChallenge = {
  id: string;
  title: string;
  badge_tag: "AVAILABLE" | "IN_PROGRESS" | "COMPLETED";
  description: string;
  progress_label: string;
  current_progress: number;
  total_progress: number;
  unit: string;
  reward_points: number;
  icon_name: string;
  theme_color: string;
};

export type MemberPerk = {
  id: string;
  title: string;
  description: string;
  cost_pts: number;
  is_available: boolean;
};

export type MemberGamificationSummary = {
  points: number;
  streak_days: number;
  pass_status: string;
  unlocked_count: number;
  total_badges_count: number;
  badges: MemberBadge[];
  challenges: MemberChallenge[];
  perks: MemberPerk[];
};

export type RedeemPerkResponse = {
  success: boolean;
  message: string;
  remaining_points: number;
  redemption_id: string;
};

export type SupportTicketCreate = {
  category?: string;
  subject: string;
  message: string;
};

export type SupportTicket = {
  ticket_uuid: string;
  gym_uuid: string;
  gym_name?: string | null;
  member_uuid: string;
  member_name: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
};

export type MemberDashboardSummary = {
  member_uuid: string;
  member_name: string;
  gym_uuid: string;
  gym_name?: string | null;
  profile_photo?: string | null;
  membership_plan_name?: string | null;
  membership_status: string;
  membership_start_date?: string | null;
  membership_expiry_date?: string | null;
  days_remaining: number;
  assigned_trainer_name?: string | null;
  today_attendance_status: string;
  today_workout_plan?: MemberWorkout | null;
  today_meal_plan?: MemberMealPlan | null;
  pending_payment_amount_cents: number;
  pending_payment_currency: string;
  upcoming_class?: MemberClass | null;
  fitness_goal_progress: number;
  quick_actions: string[];
};
export type ActivitySessionInput = {
  session_id: string;
  activity_type: "walking" | "running" | "cycling" | "gym_workout" | "other";
  started_at: string;
  ended_at: string;
  duration_minutes: number;
  distance_km?: number | null;
  steps?: number | null;
  active_calories?: number | null;
  intensity?: "light" | "moderate" | "vigorous";
  source?: "health_kit" | "health_connect" | "ios_pedometer" | "android_foreground" | "gps" | "manual";
  is_measured?: boolean;
};

export type ActivitySessionRecord = ActivitySessionInput & {
  estimated_active_calories: number;
  calories_is_measured: boolean;
};

export type ActivityGoalSettings = {
  steps_goal: number;
  distance_goal_km: number;
  calories_goal: number;
  active_minutes_goal: number;
  weekly_active_days_goal: number;
  weekly_steps_goal: number;
  weekly_distance_goal_km: number;
  weekly_calories_goal: number;
  updated_at?: string | null;
};

export type ActivityGoalSettingsUpdate = Partial<Omit<ActivityGoalSettings, "updated_at">>;

export type ActivityDataSourceId = "health_kit" | "health_connect" | "device_pedometer" | "gps_location";

export type ActivityDataSourceRecord = {
  source_id: ActivityDataSourceId;
  connected: boolean;
  permission_status: "granted" | "denied" | "undetermined" | "unavailable";
  last_synced_at?: string | null;
};

export type ActivityNotificationPreferences = {
  step_goal_achieved: boolean;
  calorie_goal_achieved: boolean;
  distance_goal_achieved: boolean;
  activity_reminder: boolean;
  inactivity_reminder: boolean;
  workout_reminder: boolean;
  weekly_summary: boolean;
  membership_expiry: boolean;
  gym_announcements: boolean;
  reminder_time: string;
  quiet_start?: string | null;
  quiet_end?: string | null;
  timezone?: string | null;
};

export type ActivityNotificationPreferencesUpdate = Partial<ActivityNotificationPreferences>;

export type DeviceSyncRecord = {
  device_id: string;
  source: string;
  last_synced_at?: string | null;
  last_activity_date?: string | null;
};

export type MemberHealthSettings = {
  goals: ActivityGoalSettings;
  background_sync_enabled: boolean;
  share_activity_with_trainer: boolean;
  data_sources: ActivityDataSourceRecord[];
  notification_preferences: ActivityNotificationPreferences;
  device_sync_records: DeviceSyncRecord[];
  last_synced_at?: string | null;
};

export type MemberHealthSettingsUpdate = {
  background_sync_enabled?: boolean;
  share_activity_with_trainer?: boolean;
  data_sources?: ActivityDataSourceRecord[];
  notification_preferences?: ActivityNotificationPreferencesUpdate;
};

export type MemberActivityPeriodSummary = {
  period: "weekly" | "monthly";
  days_tracked: number;
  active_days: number;
  total_steps: number;
  total_distance_km: number;
  total_active_calories: number;
  total_active_minutes: number;
  average_daily_steps: number;
};

export type MemberActivityStreaks = {
  current_streak_days: number;
  longest_streak_days: number;
  best_steps_day: number;
  best_steps_date?: string | null;
  best_distance_km: number;
  best_calories_day: number;
};

export type MemberActivityDay = {
  activity_date: string;
  steps: number;
  distance_km: number;
  hourly_steps: number[];
  calories_completed: number;
  calories_logged?: number;
  calories_estimated?: number;
  calories_source?: "steps" | "logged" | "sessions" | "none";
  calorie_estimate_weight_kg?: number | null;
  calorie_estimate_uses_default_weight?: boolean;
  calories_target: number;
  calories_remaining: number;
  completion_percentage: number;
  steps_goal?: number;
  distance_goal_km?: number;
  active_minutes?: number;
  active_minutes_goal?: number;
  resting_calories_estimated?: number;
  distance_source?: string;
  distance_is_measured?: boolean;
  stride_length_m?: number;
  steps_is_measured?: boolean;
  sessions?: ActivitySessionRecord[];
  data_sources?: string[];
  source?: string | null;
  updated_at?: string | null;
};

export type MemberActivityHistory = {
  today: MemberActivityDay;
  items: MemberActivityDay[];
  total: number;
  goals?: ActivityGoalSettings;
  weekly_summary?: MemberActivityPeriodSummary;
  monthly_summary?: MemberActivityPeriodSummary;
  streaks?: MemberActivityStreaks;
};

export type MemberActivitySync = {
  activity_date: string;
  utc_offset_minutes: number;
  device_id: string;
  hourly_steps?: number[];
  source: "ios_pedometer" | "android_foreground" | "health_kit" | "health_connect" | "gps" | "dashboard";
  client_sync_id?: string;
  measured_distance_km?: number;
  distance_source?: "health_kit" | "health_connect" | "gps" | "estimated_stride";
  active_minutes?: number;
  sessions?: ActivitySessionInput[];
};
