import { apiClient, resolveAbortSignal, type AbortSignalInput } from "./client";
import type {
  Attendance,
  AttendanceCreatePayload,
  AttendanceUpdatePayload,
  DietPlan,
  DietPlanCreatePayload,
  DietPlanUpdatePayload,
  Gym,
  GymProfileChangeDecisionResponse,
  GymProfileChangeRequest,
  GymProfileChangeRequestPayload,
  GymSoftwareSubscription,
  GymSubscriptionRenewalPayload,
  GymSubscriptionRenewalResponse,
  GymSupportTicket,
  GymUpdatePayload,
  GymUser,
  ManagedUser,
  ManagedUserRole,
  MembershipPlan,
  MembershipPlanCreatePayload,
  MembershipPlanUpdatePayload,
  MemberInquiry,
  MemberInquiryCount,
  MessageResponse,
  Payment,
  PaymentCreatePayload,
  PaymentUpdatePayload,
  Trainer,
  TrainerRatingSummary,
  TrainerCreatePayload,
  TrainerSelfUpdatePayload,
  TrainerUpdatePayload,
  RoleName,
  UserCreatePayload,
  UserRoleCounts,
  UserUpdatePayload,
  DayWiseWorkoutAssignPayload,
  DefaultWorkoutCatalog,
  WeeklyProgramAssignPayload,
  WorkoutPlan,
  WorkoutPlanCreatePayload,
  WorkoutPlanUpdatePayload
} from "../../types/saas";
import type { DefaultMealCatalog, MemberNutritionDaySummary, MemberWorkoutScheduleOverview } from "../../types/member";

export type ListParams = {
  skip?: number;
  limit?: number;
  gym_id?: string;
};

export type StaffListParams = ListParams & {
  q?: string;
  role?: RoleName;
};

export type UserListParams = ListParams & {
  q?: string;
  role?: ManagedUserRole;
  gym_id?: string;
};

type CrudApi<TRead, TCreate, TUpdate> = {
  list: (params?: ListParams, signal?: AbortSignal) => Promise<TRead[]>;
  get: (id: string, signal?: AbortSignal) => Promise<TRead>;
  create: (payload: TCreate) => Promise<TRead>;
  update: (id: string, payload: TUpdate) => Promise<TRead>;
  remove: (id: string) => Promise<MessageResponse>;
};

function createCrudApi<TRead, TCreate, TUpdate>(basePath: string): CrudApi<TRead, TCreate, TUpdate> {
  return {
    async list(params?: ListParams, signal?: AbortSignal) {
      const response = await apiClient.get<TRead[]>(basePath, { params, signal });
      return response.data;
    },
    async get(id: string, signal?: AbortSignal) {
      const response = await apiClient.get<TRead>(`${basePath}/${id}`, { signal });
      return response.data;
    },
    async create(payload: TCreate) {
      const response = await apiClient.post<TRead>(basePath, payload);
      return response.data;
    },
    async update(id: string, payload: TUpdate) {
      const response = await apiClient.patch<TRead>(`${basePath}/${id}`, payload);
      return response.data;
    },
    async remove(id: string) {
      const response = await apiClient.delete<MessageResponse>(`${basePath}/${id}`);
      return response.data;
    }
  };
}

export const gymsApi = {
  async getMyGym(signal?: AbortSignalInput) {
    const response = await apiClient.get<Gym>("/gyms/me", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },
  async updateMyGym(payload: GymUpdatePayload) {
    const response = await apiClient.patch<Gym>("/gyms/me", payload);
    return response.data;
  },
  async getSubscription() {
    const response = await apiClient.get<GymSoftwareSubscription>("/gyms/me/subscription");
    return response.data;
  },
  async requestSubscriptionRenewal(payload: GymSubscriptionRenewalPayload) {
    const response = await apiClient.post<GymSubscriptionRenewalResponse>(
      "/gyms/me/subscription/renewal-request",
      payload
    );
    return response.data;
  },
  async getSupportTickets() {
    const response = await apiClient.get<GymSupportTicket[]>("/gyms/me/support-tickets");
    return response.data;
  },
  async createSupportTicket(payload: { category: string; summary: string; description: string }) {
    const response = await apiClient.post<GymSupportTicket>("/gyms/me/support-tickets", payload);
    return response.data;
  },
  async requestDeletion(payload: { reason: string; confirmation_text: string; password: string }) {
    const response = await apiClient.post<MessageResponse>("/gyms/me/deletion-request", payload);
    return response.data;
  },
  async listProfileChangeRequests(signal?: AbortSignalInput) {
    const response = await apiClient.get<GymProfileChangeRequest[]>(
      "/gyms/me/profile-change-requests",
      { signal: resolveAbortSignal(signal) }
    );
    return response.data;
  },
  async submitProfileChangeRequest(payload: GymProfileChangeRequestPayload) {
    const response = await apiClient.post<GymProfileChangeRequest>(
      "/gyms/me/profile-change-requests",
      payload
    );
    return response.data;
  },
  async approveProfileChangeRequest(requestId: string, review_note?: string | null) {
    const response = await apiClient.post<GymProfileChangeDecisionResponse>(
      `/gyms/me/profile-change-requests/${requestId}/approve`,
      { review_note: review_note || null }
    );
    return response.data;
  },
  async rejectProfileChangeRequest(requestId: string, review_note?: string | null) {
    const response = await apiClient.post<GymProfileChangeDecisionResponse>(
      `/gyms/me/profile-change-requests/${requestId}/reject`,
      { review_note: review_note || null }
    );
    return response.data;
  },
  async cancelProfileChangeRequest(requestId: string) {
    const response = await apiClient.post<GymProfileChangeRequest>(
      `/gyms/me/profile-change-requests/${requestId}/cancel`
    );
    return response.data;
  }
};

export const trainersApi = {
  ...createCrudApi<Trainer, TrainerCreatePayload, TrainerUpdatePayload>("/trainers"),
  async me() {
    return (await apiClient.get<Trainer>("/trainers/me")).data;
  },
  async updateMe(payload: TrainerSelfUpdatePayload) {
    return (await apiClient.patch<Trainer>("/trainers/me", payload)).data;
  },
  async myFeedback() {
    return (await apiClient.get<TrainerRatingSummary>("/trainers/me/feedback")).data;
  },
  async getFeedback(id: string) {
    return (await apiClient.get<TrainerRatingSummary>(`/trainers/${id}/feedback`)).data;
  },
};
export const staffApi = {
  async list(params?: StaffListParams) {
    const response = await apiClient.get<GymUser[]>("/staff", { params });
    return response.data;
  }
};
export const usersApi = {
  async list(params?: UserListParams) {
    const response = await apiClient.get<ManagedUser[]>("/users", { params });
    return response.data;
  },
  async counts(params?: Pick<UserListParams, "gym_id">) {
    const response = await apiClient.get<UserRoleCounts>("/users/counts", { params });
    return response.data;
  },
  async create(payload: UserCreatePayload) {
    const response = await apiClient.post<ManagedUser>("/users", payload);
    return response.data;
  },
  async update(userId: string, payload: UserUpdatePayload) {
    const response = await apiClient.patch<ManagedUser>(`/users/${userId}`, payload);
    return response.data;
  },
  async remove(userId: string) {
    const response = await apiClient.delete<MessageResponse>(`/users/${userId}`);
    return response.data;
  }
};
export const attendanceApi = {
  ...createCrudApi<Attendance, AttendanceCreatePayload, AttendanceUpdatePayload>("/attendance"),
  async scanQr(token: string) {
    const response = await apiClient.post<Attendance>("/attendance/scan-qr", { token });
    return response.data;
  },
  async dailyQr() {
    const response = await apiClient.get<import("../../types/saas").DailyAttendanceQr>("/attendance/daily/qr");
    return response.data;
  },
  async today(signal?: AbortSignalInput) {
    const response = await apiClient.get<import("../../types/saas").DailyAttendanceStats>("/attendance/daily/today", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },
  async scanDailyQr(token: string) {
    const response = await apiClient.post<Attendance>("/attendance/daily/scan", { token });
    return response.data;
  }
};
export const paymentsApi = createCrudApi<Payment, PaymentCreatePayload, PaymentUpdatePayload>("/payments");
export const membershipPlansApi = createCrudApi<
  MembershipPlan,
  MembershipPlanCreatePayload,
  MembershipPlanUpdatePayload
>("/membership-plans");
export const workoutPlansApi = {
  ...createCrudApi<WorkoutPlan, WorkoutPlanCreatePayload, WorkoutPlanUpdatePayload>("/workout-plans"),
  async getDefaultCatalog() {
    const response = await apiClient.get<DefaultWorkoutCatalog>("/workout-plans/default-catalog");
    return response.data;
  },
  async getMemberWeeklySchedule(
    memberId: string,
    params?: { weekOffset?: number; horizonDays?: number },
  ) {
    const queryParams: Record<string, number> = {};
    if (typeof params?.weekOffset === "number" && params.weekOffset > 0) {
      queryParams.week_offset = params.weekOffset;
    }
    if (typeof params?.horizonDays === "number" && params.horizonDays > 0) {
      queryParams.horizon_days = params.horizonDays;
    }
    const response = await apiClient.get<MemberWorkoutScheduleOverview>(
      `/workout-plans/member/${memberId}/weekly-schedule`,
      { params: Object.keys(queryParams).length > 0 ? queryParams : undefined },
    );
    return response.data;
  },
  async assignDayWise(payload: DayWiseWorkoutAssignPayload) {
    const response = await apiClient.post<WorkoutPlan>("/workout-plans/assign-day-wise", payload);
    return response.data;
  },
  async assignWeeklyProgram(payload: WeeklyProgramAssignPayload) {
    const response = await apiClient.post<WorkoutPlan[]>(
      "/workout-plans/assign-weekly-program",
      payload,
    );
    return response.data;
  },
};
export const dietPlansApi = {
  ...createCrudApi<DietPlan, DietPlanCreatePayload, DietPlanUpdatePayload>("/diet-plans"),
  async getDefaultCatalog() {
    const response = await apiClient.get<DefaultMealCatalog>("/diet-plans/default-catalog");
    return response.data;
  },
  async getMemberNutritionDay(memberId: string, targetDate?: string) {
    const response = await apiClient.get<MemberNutritionDaySummary>(
      `/diet-plans/member/${memberId}/nutrition-day`,
      { params: targetDate ? { target_date: targetDate } : undefined },
    );
    return response.data;
  },
  async generateFromWorkout(payload: {
    member_id: string;
    trainer_id?: string | null;
    workout_key?: string;
    target_date?: string;
    starts_at?: string;
    ends_at?: string;
    title?: string;
    calories_per_day?: number;
  }) {
    const response = await apiClient.post<DietPlan>("/diet-plans/generate-from-workout", payload);
    return response.data;
  },
  async removeAllForMember(memberId: string) {
    const response = await apiClient.delete<{ message: string }>(`/diet-plans/member/${memberId}`);
    return response.data;
  },
};
export const memberInquiriesApi = {
  async count() {
    return (await apiClient.get<MemberInquiryCount>("/member-inquiries/count")).data;
  },
  async list(signal?: AbortSignalInput) {
    return (await apiClient.get<MemberInquiry[]>("/member-inquiries", {
      signal: resolveAbortSignal(signal),
    })).data;
  },
  async create(payload: Pick<MemberInquiry, "full_name" | "email" | "phone" | "message" | "primary_goal">) {
    return (await apiClient.post<MemberInquiry>("/member-inquiries", payload)).data;
  },
  async update(id: string, payload: Pick<Partial<MemberInquiry>, "status" | "message">) {
    return (await apiClient.patch<MemberInquiry>(`/member-inquiries/${id}`, payload)).data;
  },
};
