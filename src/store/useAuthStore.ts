import { Platform } from "react-native";
import { create } from "zustand";

import {
  clearStoredSession,
  hasWebSessionHint,
  isSessionExpired,
  loadStoredSession,
  loadStoredSessionStatusSync,
  saveStoredSession,
  subscribeWebSessionChanges,
} from "../services/authSessionStorage";
import { apiClient, getApiStatus, setApiAuthHandlers, setApiTokens } from "../services/api/client";
import { queryClient } from "../services/queryClient";
import type { AuthResponse, AuthUser, PermissionCode, PlanRestrictionReason, TokenPair } from "../types/saas";

export const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please sign in again.";

type AuthState = {
  user: AuthUser | null;
  tokens: TokenPair | null;
  isAuthenticated: boolean;
  isHydrating: boolean;
  hasHydrated: boolean;
  sessionNotice: string | null;
  hydrateSession: () => Promise<void>;
  revalidateSession: () => Promise<void>;
  refreshCurrentUser: () => Promise<AuthUser | null>;
  setPlanRestriction: (reason: PlanRestrictionReason | null, expiryDate?: string | null) => void;
  setSession: (session: AuthResponse) => void;
  updateTokens: (tokens: TokenPair) => void;
  expireSession: (message?: string) => void;
  clearSessionNotice: () => void;
  clearSession: () => void;
  hasPermission: (permission: PermissionCode) => boolean;
};

const loggedOutState = {
  user: null,
  tokens: null,
  isAuthenticated: false,
  isHydrating: false,
  hasHydrated: true,
  sessionNotice: null as string | null,
};

let sessionRevision = 0;

function getInitialAuthState() {
  if (Platform.OS === "web") {
    const { session: restored, expired } = loadStoredSessionStatusSync();
    if (restored) {
      setApiTokens(restored.tokens);
      return {
        user: restored.user,
        tokens: restored.tokens,
        isAuthenticated: true,
        isHydrating: false,
        hasHydrated: true,
        sessionNotice: null as string | null,
      };
    }
    if (hasWebSessionHint()) {
      setApiTokens(null);
      return {
        user: null,
        tokens: null,
        isAuthenticated: false,
        isHydrating: true,
        hasHydrated: false,
        sessionNotice: null as string | null,
      };
    }
    setApiTokens(null);
    return {
      ...loggedOutState,
      sessionNotice: expired ? SESSION_EXPIRED_MESSAGE : null,
    };
  }
  return {
    user: null,
    tokens: null,
    isAuthenticated: false,
    isHydrating: true,
    hasHydrated: false,
    sessionNotice: null as string | null,
  };
}

const initialAuthState = getInitialAuthState();

export const useAuthStore = create<AuthState>((set, get) => ({
  ...initialAuthState,
  hydrateSession: async () => {
    const revision = ++sessionRevision;
    const current = get();
    // On web, if we already have an in-memory session, revalidate silently in the background.
    if (Platform.OS === "web" && current.hasHydrated) {
      if (current.isAuthenticated && current.tokens) {
        await get().revalidateSession();
      }
      return;
    }

    set({ isHydrating: true });

    let restoredSession: AuthResponse | null = null;
    try {
      restoredSession = await loadStoredSession();
      if (revision !== sessionRevision) return;

      if (!restoredSession && Platform.OS === "web" && hasWebSessionHint()) {
        const refreshResponse = await apiClient.post<TokenPair>("/auth/refresh", {});
        if (revision !== sessionRevision) return;
        setApiTokens(refreshResponse.data);

        const meResponse = await apiClient.get<AuthUser>("/auth/me");
        if (revision !== sessionRevision) return;
        if (meResponse.data.role === "super_admin") {
          throw Object.assign(new Error("Super Admin accounts must use the Super Admin application."), { response: { status: 403 } });
        }

        const tokens = get().tokens ?? refreshResponse.data;
        const verifiedSession = { tokens, user: meResponse.data };
        await saveStoredSession(verifiedSession);
        if (revision !== sessionRevision) return;
        set({
          user: meResponse.data,
          tokens,
          isAuthenticated: true,
          isHydrating: false,
          hasHydrated: true,
          sessionNotice: null,
        });
        return;
      }

      if (!restoredSession) {
        setApiTokens(null);
        set(loggedOutState);
        return;
      }

      setApiTokens(restoredSession.tokens);
      set({
        user: restoredSession.user,
        tokens: restoredSession.tokens,
        isAuthenticated: true,
        isHydrating: false,
        hasHydrated: true,
      });

      const response = await apiClient.get<AuthUser>("/auth/me");
      if (revision !== sessionRevision) return;
      if (response.data.role === "super_admin") {
        throw Object.assign(new Error("Super Admin accounts must use the Super Admin application."), { response: { status: 403 } });
      }
      // /auth/me may refresh expired tokens. Persist the refreshed pair.
      const tokens = get().tokens ?? restoredSession.tokens;
      const verifiedSession = { tokens, user: response.data };
      await saveStoredSession(verifiedSession);
      if (revision !== sessionRevision) return;
      set({
        user: response.data,
        tokens,
        isAuthenticated: true,
        isHydrating: false,
        hasHydrated: true
      });
    } catch (error) {
      if (revision !== sessionRevision) return;
      const status = getApiStatus(error) ?? 0;
      if ([401, 403].includes(status)) {
        setApiTokens(null);
        await clearStoredSession().catch(() => undefined);
        if (revision !== sessionRevision) return;
        queryClient.clear();
        set({ ...loggedOutState, sessionNotice: SESSION_EXPIRED_MESSAGE });
        return;
      }
      // Transient network error / backend restart: preserve a valid stored session
      // so the user stays logged in until they explicitly sign out.
      if (restoredSession) {
        setApiTokens(restoredSession.tokens, true);
        set({
          user: restoredSession.user,
          tokens: restoredSession.tokens,
          isAuthenticated: true,
          isHydrating: false,
          hasHydrated: true,
        });
        return;
      }
      setApiTokens(null);
      set(loggedOutState);
    }
  },
  revalidateSession: async () => {
    const state = get();
    if (!state.isAuthenticated || !state.tokens) return;
    if (isSessionExpired({ tokens: state.tokens })) {
      get().expireSession(SESSION_EXPIRED_MESSAGE);
      return;
    }
    const revision = sessionRevision;
    try {
      const response = await apiClient.get<AuthUser>("/auth/me");
      if (revision !== sessionRevision) return;
      if (response.data.role === "super_admin") {
        throw Object.assign(new Error("Super Admin accounts must use the Super Admin application."), { response: { status: 403 } });
      }
      const prevRestricted = Boolean(get().user?.access_restricted);
      const nextUser = response.data;
      const nextTokens = get().tokens ?? state.tokens;
      await saveStoredSession({ user: nextUser, tokens: nextTokens }).catch(() => undefined);
      if (revision !== sessionRevision) return;
      set({
        user: nextUser,
        tokens: nextTokens,
        isAuthenticated: true,
        isHydrating: false,
        hasHydrated: true,
      });
      if (prevRestricted && !nextUser.access_restricted) {
        void queryClient.invalidateQueries();
      }
    } catch (error) {
      if (revision !== sessionRevision) return;
      const status = getApiStatus(error) ?? 0;
      if ([401, 403].includes(status)) {
        setApiTokens(null);
        await clearStoredSession().catch(() => undefined);
        if (revision !== sessionRevision) return;
        queryClient.clear();
        set({ ...loggedOutState, sessionNotice: SESSION_EXPIRED_MESSAGE });
      }
      // Keep user authenticated on transient network/5xx errors.
    }
  },
  refreshCurrentUser: async () => {
    const state = get();
    if (!state.isAuthenticated || !state.tokens) return null;
    const revision = sessionRevision;
    try {
      const response = await apiClient.get<AuthUser>("/auth/me");
      if (revision !== sessionRevision) return null;
      const prevRestricted = Boolean(get().user?.access_restricted);
      const nextUser = response.data;
      const nextTokens = get().tokens ?? state.tokens;
      await saveStoredSession({ user: nextUser, tokens: nextTokens }).catch(() => undefined);
      set({ user: nextUser });
      if (prevRestricted && !nextUser.access_restricted) {
        void queryClient.invalidateQueries();
      }
      return nextUser;
    } catch {
      return null;
    }
  },
  setPlanRestriction: (reason, expiryDate) => {
    const current = get().user;
    if (!current) return;
    const nextRestricted = Boolean(reason);
    const prevRestricted = Boolean(current.access_restricted);
    if (
      prevRestricted === nextRestricted &&
      (current.restriction_reason ?? null) === (reason ?? null) &&
      (expiryDate === undefined || (current.plan_expiry_date ?? null) === expiryDate)
    ) {
      return;
    }
    const updatedUser: AuthUser = {
      ...current,
      access_restricted: nextRestricted,
      restriction_reason: reason,
      ...(expiryDate !== undefined ? { plan_expiry_date: expiryDate } : {}),
    };
    const tokens = get().tokens;
    if (tokens) {
      void saveStoredSession({ user: updatedUser, tokens }).catch(() => undefined);
    }
    set({ user: updatedUser });
    if (prevRestricted && !nextRestricted) {
      void queryClient.invalidateQueries();
    }
  },
  setSession: (session) => {
    if (session.user.role === "super_admin") {
      setApiTokens(null);
      void clearStoredSession().catch(() => undefined);
      set(loggedOutState);
      return;
    }
    sessionRevision += 1;
    queryClient.clear();
    setApiTokens(session.tokens);
    void saveStoredSession(session).catch(() => undefined);
    set({
      user: session.user,
      tokens: session.tokens,
      isAuthenticated: true,
      isHydrating: false,
      hasHydrated: true,
      sessionNotice: null,
    });
  },
  updateTokens: (tokens) => {
    setApiTokens(tokens, true);
    const user = get().user;
    if (user) {
      void saveStoredSession({ user, tokens }).catch(() => undefined);
    }
    set({ tokens });
  },
  expireSession: (message = SESSION_EXPIRED_MESSAGE) => {
    sessionRevision += 1;
    setApiTokens(null);
    queryClient.clear();
    void clearStoredSession().catch(() => undefined);
    set({
      ...loggedOutState,
      sessionNotice: message,
    });
  },
  clearSessionNotice: () => {
    if (get().sessionNotice !== null) {
      set({ sessionNotice: null });
    }
  },
  clearSession: () => {
    sessionRevision += 1;
    setApiTokens(null);
    queryClient.clear();
    void clearStoredSession().catch(() => undefined);
    set({
      ...loggedOutState,
      sessionNotice: null,
    });
  },
  hasPermission: (permission) => {
    const user = get().user;
    return Boolean(user?.permissions.includes(permission));
  }
}));

setApiAuthHandlers({
  onTokensRefreshed: (tokens) => useAuthStore.getState().updateTokens(tokens),
  onAuthExpired: () => {
    useAuthStore.getState().expireSession(SESSION_EXPIRED_MESSAGE);
  },
  onPlanRestricted: (reason) => {
    if (
      reason === "member_plan_expired" ||
      reason === "member_pending_approval" ||
      reason === "gym_plan_expired" ||
      reason === "gym_plan_unpaid"
    ) {
      useAuthStore.getState().setPlanRestriction(reason);
    }
  }
});

// Keep open browser tabs synchronized on explicit logout or new user sign-in via the token-free hint.
subscribeWebSessionChanges((event) => {
  const current = useAuthStore.getState();
  if (event.kind === "logged_out") {
    if (current.isAuthenticated || current.tokens) {
      sessionRevision += 1;
      setApiTokens(null);
      queryClient.clear();
      useAuthStore.setState(loggedOutState);
    }
    return;
  }
  if (!current.isAuthenticated || current.user?.id !== event.userId) {
    sessionRevision += 1;
    setApiTokens(null);
    if (current.user?.id && current.user.id !== event.userId) {
      queryClient.clear();
    }
    useAuthStore.setState({ isHydrating: true, hasHydrated: false });
    void useAuthStore.getState().hydrateSession();
  }
});
