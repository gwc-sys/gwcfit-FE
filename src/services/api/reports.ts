import { apiClient, resolveAbortSignal, type AbortSignalInput } from "./client";
import type { DashboardStats, GymFeedbackSummary, ManagedReview, RatingsDashboard } from "../../types/saas";

export const reportsApi = {
  async dashboard(signal?: AbortSignalInput) {
    const response = await apiClient.get<DashboardStats>("/reports/dashboard", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },
  async gymFeedback(signal?: AbortSignalInput) {
    const response = await apiClient.get<GymFeedbackSummary>("/reports/gym-feedback", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },
  async ratings(signal?: AbortSignalInput) {
    return (await apiClient.get<RatingsDashboard>("/reports/ratings", {
      signal: resolveAbortSignal(signal),
    })).data;
  },
  async replyToReview(reviewType: "gym" | "trainer", reviewId: string, reply: string) {
    return (await apiClient.put<ManagedReview>(`/reports/ratings/${reviewType}/${reviewId}/reply`, { reply })).data;
  },
};
