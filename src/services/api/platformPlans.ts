import { apiClient } from "./client";
import type { PlatformPlan } from "../../types/saas";

export const platformPlansApi = {
  async listPublic() {
    const response = await apiClient.get<PlatformPlan[]>("/platform-plans/public");
    return response.data;
  },
};
