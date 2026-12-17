const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

function createFakeWebEnv(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  const listeners = new Map();

  const localStorage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };

  const addEventListener = (type, fn) => {
    const list = listeners.get(type) ?? [];
    list.push(fn);
    listeners.set(type, list);
  };

  const removeEventListener = (type, fn) => {
    const list = listeners.get(type) ?? [];
    listeners.set(
      type,
      list.filter((item) => item !== fn)
    );
  };

  const dispatchStorageEvent = (key, newValue) => {
    if (newValue === null) {
      store.delete(key);
    } else {
      store.set(key, newValue);
    }
    for (const fn of listeners.get("storage") ?? []) {
      fn({ key, newValue });
    }
  };

  return { store, localStorage, addEventListener, removeEventListener, dispatchStorageEvent };
}

function loadTsWithMocks(relPath, mocks = {}) {
  const cache = new Map();

  function compile(fileRelPath) {
    const fullPath = path.resolve(ROOT, fileRelPath);
    if (cache.has(fullPath)) {
      return cache.get(fullPath);
    }
    const source = fs.readFileSync(fullPath, "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: fullPath,
    });

    const mod = new Module(fullPath, module);
    mod.filename = fullPath;
    mod.paths = Module._nodeModulePaths(path.dirname(fullPath));

    const originalLoad = Module._load;
    Module._load = function (request, parent, isMain) {
      if (Object.prototype.hasOwnProperty.call(mocks, request)) {
        return mocks[request];
      }
      if (request.startsWith(".") && parent && parent.filename.startsWith(ROOT)) {
        const candidate = path.resolve(path.dirname(parent.filename), request);
        const relNormalized = path.relative(ROOT, candidate).replace(/\\/g, "/");
        if (Object.prototype.hasOwnProperty.call(mocks, relNormalized)) {
          return mocks[relNormalized];
        }
        for (const ext of [".ts", ".tsx"]) {
          if (fs.existsSync(candidate + ext)) {
            return compile(path.relative(ROOT, candidate + ext));
          }
        }
      }
      return originalLoad.call(this, request, parent, isMain);
    };

    try {
      mod._compile(outputText, fullPath);
    } finally {
      Module._load = originalLoad;
    }

    cache.set(fullPath, mod.exports);
    return mod.exports;
  }

  return compile(relPath);
}

const SAMPLE_SESSION = {
  user: {
    id: "user-owner-1",
    gym_id: "gym-1",
    email: "owner@zdfitness.com",
    full_name: "ZD Owner",
    role: "gym_owner",
    permissions: ["manage_members", "manage_payments", "manage_reports"],
    access_restricted: false,
    restriction_reason: null,
    plan_expiry_date: "2027-12-31",
  },
  tokens: {
    access_token: "access-token-initial",
    refresh_token: "refresh-token-initial",
    token_type: "bearer",
  },
};

test("1. authSessionStorage keeps JWTs strictly in memory on web and stores only a token-free hint in localStorage", () => {
  const env = createFakeWebEnv({
    "pulsefit.auth.session.v2": JSON.stringify(SAMPLE_SESSION),
    "pulsefit.auth.session.v1": JSON.stringify(SAMPLE_SESSION),
  });
  const prevLS = globalThis.localStorage;
  const prevAdd = globalThis.addEventListener;
  const prevRemove = globalThis.removeEventListener;
  globalThis.localStorage = env.localStorage;
  globalThis.addEventListener = env.addEventListener;
  globalThis.removeEventListener = env.removeEventListener;

  try {
    const mocks = {
      "react-native": { Platform: { OS: "web" } },
      "expo-secure-store": {},
    };

    const storage1 = loadTsWithMocks("src/services/authSessionStorage.ts", mocks);
    assert.equal(storage1.hasWebSessionHint(), false);
    assert.equal(env.localStorage.getItem(storage1.AUTH_SESSION_STORAGE_KEY), null);
    assert.equal(env.localStorage.getItem("pulsefit.auth.session.v1"), null);

    // Save in memory + token-free hint
    storage1.saveStoredSession(SAMPLE_SESSION);
    assert.equal(env.localStorage.getItem(storage1.AUTH_SESSION_STORAGE_KEY), null);
    const hintRaw = env.localStorage.getItem(storage1.AUTH_WEB_SESSION_HINT_KEY);
    assert.ok(hintRaw, "must write token-free session hint to localStorage");
    assert.equal(hintRaw.includes("access_token"), false);
    assert.equal(hintRaw.includes("refresh_token"), false);
    assert.equal(hintRaw.includes(SAMPLE_SESSION.tokens.refresh_token), false);
    assert.deepEqual(storage1.loadStoredSessionSync(), SAMPLE_SESSION);

    // Fresh page load has NO in-memory tokens, only the hint (cookie lives in browser HttpOnly storage)
    const storage2 = loadTsWithMocks("src/services/authSessionStorage.ts", mocks);
    assert.equal(storage2.loadStoredSessionSync(), null);
    assert.equal(storage2.hasWebSessionHint(), true);

    // Explicit logout clears both in-memory session and hint
    storage2.clearStoredSession();
    assert.equal(env.localStorage.getItem(storage2.AUTH_WEB_SESSION_HINT_KEY), null);
    assert.equal(storage2.hasWebSessionHint(), false);
  } finally {
    globalThis.localStorage = prevLS;
    globalThis.addEventListener = prevAdd;
    globalThis.removeEventListener = prevRemove;
  }
});

test("2. useAuthStore re-hydrates web reload via HttpOnly cookie /auth/refresh + /auth/me, survives transient network failures, and syncs cross-tab logout", async () => {
  const env = createFakeWebEnv({
    "pulsefit.auth.hint.v3": JSON.stringify({ active: true, userId: SAMPLE_SESSION.user.id, updatedAt: Date.now() }),
  });
  const prevLS = globalThis.localStorage;
  const prevAdd = globalThis.addEventListener;
  const prevRemove = globalThis.removeEventListener;
  globalThis.localStorage = env.localStorage;
  globalThis.addEventListener = env.addEventListener;
  globalThis.removeEventListener = env.removeEventListener;

  try {
    let apiTokens = null;
    let getMeBehavior = "ok";
    let queryCleared = 0;

    const clientMock = {
      apiClient: {
        post: async (url) => {
          assert.equal(url, "/auth/refresh");
          return {
            data: {
              access_token: "access-cookie-rehydrated",
              refresh_token: "refresh-cookie-rehydrated",
              token_type: "bearer",
            },
          };
        },
        get: async () => {
          if (getMeBehavior === "network_error") {
            throw new Error("Network Error");
          }
          if (getMeBehavior === "unauthorized") {
            const err = new Error("Unauthorized");
            err.response = { status: 401 };
            throw err;
          }
          return { data: { ...SAMPLE_SESSION.user, full_name: "ZD Owner Refreshed" } };
        },
      },
      getApiStatus: (err) => err?.response?.status,
      setApiAuthHandlers: () => {},
      setApiTokens: (tokens) => {
        apiTokens = tokens;
      },
    };

    const mocks = {
      "react-native": { Platform: { OS: "web" } },
      "expo-secure-store": {},
      "src/services/api/client": clientMock,
      "src/services/queryClient": {
        queryClient: {
          clear: () => {
            queryCleared += 1;
          },
          invalidateQueries: async () => {},
        },
      },
    };

    const { useAuthStore } = loadTsWithMocks("src/store/useAuthStore.ts", mocks);

    // Cold reload starts hydrating from the cookie hint rather than trusting tokens in localStorage
    const bootState = useAuthStore.getState();
    assert.equal(bootState.isHydrating, true);
    assert.equal(bootState.hasHydrated, false);

    await useAuthStore.getState().hydrateSession();
    assert.equal(useAuthStore.getState().isAuthenticated, true);
    assert.equal(useAuthStore.getState().hasHydrated, true);
    assert.equal(useAuthStore.getState().user.full_name, "ZD Owner Refreshed");
    assert.equal(apiTokens.access_token, "access-cookie-rehydrated");
    assert.equal(env.localStorage.getItem("pulsefit.auth.session.v2"), null);

    // Background revalidation during temporary network outage MUST keep user logged in
    getMeBehavior = "network_error";
    await useAuthStore.getState().revalidateSession();
    assert.equal(useAuthStore.getState().isAuthenticated, true);
    assert.ok(env.localStorage.getItem("pulsefit.auth.hint.v3"));

    // Background revalidation succeeding silently updates user without clearing queryClient
    getMeBehavior = "ok";
    await useAuthStore.getState().revalidateSession();
    assert.equal(useAuthStore.getState().user.full_name, "ZD Owner Refreshed");
    assert.equal(queryCleared, 0);

    // Cross-tab explicit logout clears this tab too
    env.dispatchStorageEvent("pulsefit.auth.hint.v3", null);
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(useAuthStore.getState().user, null);
    assert.equal(apiTokens, null);
  } finally {
    globalThis.localStorage = prevLS;
    globalThis.addEventListener = prevAdd;
    globalThis.removeEventListener = prevRemove;
  }
});

test("3. Web RootNavigatorView opens Dashboard directly when authenticated on reload and skips Splash on explicit logout", () => {
  const webRootSource = fs.readFileSync(
    path.resolve(ROOT, "src/ui/web/navigation/RootNavigator.tsx"),
    "utf8"
  );
  const sharedRootSource = fs.readFileSync(
    path.resolve(ROOT, "src/navigation/RootNavigator.tsx"),
    "utf8"
  );

  // Web RootNavigatorView initializes splashSkipped to true when navigationState is already "app" or session expired
  assert.match(webRootSource, /useState\(\s*\(\)\s*=>\s*currentNavState\s*===\s*"app"\s*\|\|\s*hasSessionNotice\s*\)/);
  assert.match(webRootSource, /if\s*\(\(currentNavState\s*===\s*"app"\s*\|\|\s*hasSessionNotice\)\s*&&\s*!splashSkipped\)\s*\{\s*setSplashSkipped\(true\);/);

  // Shared RootNavigator runs silent background revalidateSession when already hydrated & authenticated
  assert.match(sharedRootSource, /const revalidateSession = useAuthStore\(\(state\) => state\.revalidateSession\)/);
  assert.match(sharedRootSource, /void revalidateSession\(\)/);
});

function makeFakeJwt(expSeconds) {
  const encode = (obj) =>
    Buffer.from(JSON.stringify(obj), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "user-owner-1", exp: expSeconds })}.sig`;
}

test("4. Expired cookie refresh sets session-expired notice; valid cookie refresh keeps user logged in cleanly", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const envExpired = createFakeWebEnv({
    "pulsefit.auth.hint.v3": JSON.stringify({ active: true, userId: SAMPLE_SESSION.user.id, updatedAt: Date.now() }),
  });
  const prevLS = globalThis.localStorage;
  const prevAdd = globalThis.addEventListener;
  const prevRemove = globalThis.removeEventListener;
  globalThis.localStorage = envExpired.localStorage;
  globalThis.addEventListener = envExpired.addEventListener;
  globalThis.removeEventListener = envExpired.removeEventListener;

  try {
    let shouldFailRefresh = true;
    const mocks = {
      "react-native": { Platform: { OS: "web" } },
      "expo-secure-store": {},
      "src/services/api/client": {
        apiClient: {
          post: async () => {
            if (shouldFailRefresh) {
              const err = new Error("Expired cookie");
              err.response = { status: 401 };
              throw err;
            }
            return {
              data: {
                access_token: makeFakeJwt(nowSec + 900),
                refresh_token: makeFakeJwt(nowSec + 86400),
                token_type: "bearer",
              },
            };
          },
          get: async () => ({ data: SAMPLE_SESSION.user }),
        },
        getApiStatus: (err) => err?.response?.status,
        setApiAuthHandlers: () => {},
        setApiTokens: () => {},
      },
      "src/services/queryClient": {
        queryClient: { clear: () => {}, invalidateQueries: async () => {} },
      },
    };

    const expiredStoreMod = loadTsWithMocks("src/store/useAuthStore.ts", mocks);
    await expiredStoreMod.useAuthStore.getState().hydrateSession();
    const expiredBoot = expiredStoreMod.useAuthStore.getState();
    assert.equal(expiredBoot.isAuthenticated, false);
    assert.equal(expiredBoot.hasHydrated, true);
    assert.equal(expiredBoot.sessionNotice, expiredStoreMod.SESSION_EXPIRED_MESSAGE);
    assert.equal(envExpired.localStorage.getItem("pulsefit.auth.hint.v3"), null);

    // Case B: Valid refresh cookie re-hydrates session without exposing tokens in localStorage
    shouldFailRefresh = false;
    const envValid = createFakeWebEnv({
      "pulsefit.auth.hint.v3": JSON.stringify({ active: true, userId: SAMPLE_SESSION.user.id, updatedAt: Date.now() }),
    });
    globalThis.localStorage = envValid.localStorage;
    globalThis.addEventListener = envValid.addEventListener;
    globalThis.removeEventListener = envValid.removeEventListener;

    const validStoreMod = loadTsWithMocks("src/store/useAuthStore.ts", mocks);
    await validStoreMod.useAuthStore.getState().hydrateSession();
    const validBoot = validStoreMod.useAuthStore.getState();
    assert.equal(validBoot.isAuthenticated, true);
    assert.equal(validBoot.sessionNotice, null);
    assert.equal(envValid.localStorage.getItem("pulsefit.auth.session.v2"), null);

    // Explicit logout clears hint with NO expired error notice
    validStoreMod.useAuthStore.getState().clearSession();
    assert.equal(validStoreMod.useAuthStore.getState().isAuthenticated, false);
    assert.equal(validStoreMod.useAuthStore.getState().sessionNotice, null);
    assert.equal(envValid.localStorage.getItem("pulsefit.auth.hint.v3"), null);
  } finally {
    globalThis.localStorage = prevLS;
    globalThis.addEventListener = prevAdd;
    globalThis.removeEventListener = prevRemove;
  }
});
