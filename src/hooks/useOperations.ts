import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { shouldRetryQuery } from "../services/queryClient";
import { gymsApi, type ListParams } from "../services/api/operations";
import type { GymUpdatePayload, MessageResponse } from "../types/saas";

type ResourceApi<TRead, TCreate, TUpdate> = {
  list: (params?: ListParams, signal?: AbortSignal) => Promise<TRead[]>;
  get: (id: string, signal?: AbortSignal) => Promise<TRead>;
  create: (payload: TCreate) => Promise<TRead>;
  update: (id: string, payload: TUpdate) => Promise<TRead>;
  remove: (id: string) => Promise<MessageResponse>;
};

export const operationsQueryKeys = {
  resourceList: (resource: string, params?: ListParams) => ["operations", resource, params ?? {}] as const,
  myGym: () => ["operations", "gyms", "me"] as const,
};

export function useCrudResource<TRead, TCreate, TUpdate>(
  resource: string,
  api: ResourceApi<TRead, TCreate, TUpdate>,
  params?: ListParams,
  enabled = true
) {
  const queryClient = useQueryClient();
  const refreshRelatedData = () => Promise.all(
    ["operations", "reports", "members", "member", "attendance", "users", "diet-plans", "workout-plans"].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key] })
    )
  );
  const listQuery = useQuery({
    queryKey: operationsQueryKeys.resourceList(resource, params),
    queryFn: ({ signal }) => api.list(params, signal),
    enabled,
    retry: shouldRetryQuery
  });

  const createMutation = useMutation({
    mutationFn: (payload: TCreate) => api.create(payload),
    retry: false,
    onSuccess: refreshRelatedData
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TUpdate }) => api.update(id, payload),
    retry: false,
    onSuccess: refreshRelatedData
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.remove(id),
    retry: false,
    onSuccess: refreshRelatedData
  });

  return {
    listQuery,
    createMutation,
    updateMutation,
    deleteMutation
  };
}

export function useMyGym(enabled = true) {
  return useQuery({
    queryKey: operationsQueryKeys.myGym(),
    queryFn: ({ signal }) => gymsApi.getMyGym(signal),
    staleTime: 60_000,
    refetchOnMount: false,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    enabled,
    retry: shouldRetryQuery
  });
}

export function useUpdateMyGym() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: GymUpdatePayload) => gymsApi.updateMyGym(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries();
      queryClient.invalidateQueries({ queryKey: ["operations", "gyms"] });
    }
  });
}
