import { QueryClient } from "@tanstack/react-query";

import { getApiStatus, getRetryAfterMs } from "./api/client";

const NON_RETRYABLE_STATUS_CODES = new Set([400, 401, 403, 404, 409, 413, 415, 422, 429]);

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const statusCode = getApiStatus(error);
  if (statusCode !== undefined && NON_RETRYABLE_STATUS_CODES.has(statusCode)) {
    return false;
  }
  return failureCount < 1;
}

export function getQueryRetryDelay(attemptIndex: number, error: unknown): number {
  return getRetryAfterMs(error) ?? Math.min(1000 * 2 ** attemptIndex, 10_000);
}

export const queryClient = new QueryClient({
  defaultOptions: {
    // Navigation remounts shared web shells. Keep successful data fresh long
    // enough to reuse it and never amplify an API rate-limit response.
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: shouldRetryQuery,
      retryDelay: getQueryRetryDelay,
    }
  }
});
