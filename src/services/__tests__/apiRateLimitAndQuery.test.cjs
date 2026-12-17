const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..", "..", "..");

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

function createMocks() {
  let requestInterceptor = null;
  let responseErrorInterceptor = null;
  const fakeInstance = {
    interceptors: {
      request: {
        use: (onRequest) => {
          requestInterceptor = onRequest;
          return 0;
        },
      },
      response: {
        use: (_onOk, onErr) => {
          responseErrorInterceptor = onErr;
          return 0;
        },
      },
    },
  };
  const axiosMock = {
    __esModule: true,
    default: {
      create: () => fakeInstance,
      isAxiosError: (err) => Boolean(err && err.isAxiosError),
      post: async () => ({ data: {} }),
    },
    create: () => fakeInstance,
    isAxiosError: (err) => Boolean(err && err.isAxiosError),
  };
  const reactNativeMock = {
    NativeModules: {},
    Platform: { OS: "web", Version: "" },
  };
  const constantsMock = {
    __esModule: true,
    default: {},
  };
  const reactQueryMock = {
    QueryClient: class FakeQueryClient {
      constructor(opts) {
        this.defaultOptions = opts?.defaultOptions ?? {};
      }
    },
  };
  return {
    mocks: {
      axios: axiosMock,
      "react-native": reactNativeMock,
      "expo-constants": constantsMock,
      "@tanstack/react-query": reactQueryMock,
    },
    getRequestInterceptor: () => requestInterceptor,
    getResponseErrorInterceptor: () => responseErrorInterceptor,
  };
}

test("parseRetryAfterMs handles numeric seconds, HTTP-dates, clamping, and invalid values", () => {
  const { mocks } = createMocks();
  const clientMod = loadTsWithMocks("src/services/api/client.ts", mocks);
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);

  assert.equal(clientMod.parseRetryAfterMs("15", now), 15_000);
  assert.equal(clientMod.parseRetryAfterMs(0, now), 1_000);
  assert.equal(clientMod.parseRetryAfterMs("999", now), 300_000);
  assert.equal(clientMod.parseRetryAfterMs("Thu, 01 Jan 2026 12:00:45 GMT", now), 45_000);
  assert.equal(clientMod.parseRetryAfterMs("invalid-date", now), null);
  assert.equal(clientMod.parseRetryAfterMs(null, now), null);
});

test("shouldRetryQuery blocks 4xx/429 errors and allows single retry on 503/network", () => {
  const { mocks } = createMocks();
  const queryMod = loadTsWithMocks("src/services/queryClient.ts", mocks);

  for (const status of [400, 401, 403, 404, 409, 413, 415, 422, 429]) {
    assert.equal(
      queryMod.shouldRetryQuery(0, { isAxiosError: true, response: { status } }),
      false,
      `Expected status ${status} not to retry`
    );
  }

  assert.equal(queryMod.shouldRetryQuery(0, { isAxiosError: true, response: { status: 503 } }), true);
  assert.equal(queryMod.shouldRetryQuery(1, { isAxiosError: true, response: { status: 503 } }), false);
  assert.equal(queryMod.shouldRetryQuery(0, new Error("Network Error")), true);
  assert.equal(queryMod.shouldRetryQuery(1, new Error("Network Error")), false);
});

test("getQueryRetryDelay honors Retry-After header and falls back to exponential backoff", () => {
  const { mocks } = createMocks();
  const queryMod = loadTsWithMocks("src/services/queryClient.ts", mocks);

  const errWithHeader = {
    isAxiosError: true,
    response: { status: 429, headers: { "Retry-After": "12" } },
  };
  assert.equal(queryMod.getQueryRetryDelay(0, errWithHeader), 12_000);
  assert.equal(queryMod.getQueryRetryDelay(0, new Error("timeout")), 1_000);
  assert.equal(queryMod.getQueryRetryDelay(1, new Error("timeout")), 2_000);
});

test("429 response interceptor records active rate-limit cooldown window", async () => {
  const { mocks, getResponseErrorInterceptor } = createMocks();
  const clientMod = loadTsWithMocks("src/services/api/client.ts", mocks);
  const onErr = getResponseErrorInterceptor();
  assert.equal(typeof onErr, "function");

  clientMod.resetRateLimitCooldown();
  assert.equal(clientMod.getActiveRateLimitDelayMs(), 0);

  await assert.rejects(() =>
    onErr({
      isAxiosError: true,
      config: { url: "/reports/dashboard", _sessionEpoch: 0 },
      response: { status: 429, headers: { "retry-after": "10" } },
    })
  );

  const delay = clientMod.getActiveRateLimitDelayMs();
  assert.ok(delay >= 8_000 && delay <= 10_500, `Unexpected delay: ${delay}`);
  clientMod.resetRateLimitCooldown();
  assert.equal(clientMod.getActiveRateLimitDelayMs(), 0);
});

test("queryClient configures staleTime, refetchOnWindowFocus, refetchOnReconnect, and retry", () => {
  const { mocks } = createMocks();
  const queryMod = loadTsWithMocks("src/services/queryClient.ts", mocks);
  const qOpts = queryMod.queryClient.defaultOptions.queries;

  assert.equal(qOpts.staleTime, 60_000);
  assert.equal(qOpts.refetchOnWindowFocus, false);
  assert.equal(qOpts.refetchOnReconnect, true);
  assert.equal(qOpts.retry, queryMod.shouldRetryQuery);
  assert.equal(qOpts.retryDelay, queryMod.getQueryRetryDelay);
});

test("endpoint 429 short-circuits GETs for that bucket without blocking other buckets", async () => {
  const { mocks, getRequestInterceptor, getResponseErrorInterceptor } = createMocks();
  const clientMod = loadTsWithMocks("src/services/api/client.ts", mocks);
  const onReq = getRequestInterceptor();
  const onErr = getResponseErrorInterceptor();
  clientMod.resetRateLimitCooldown();

  await assert.rejects(() =>
    onErr({
      isAxiosError: true,
      config: { url: "/reports/dashboard", method: "get", _sessionEpoch: 0 },
      response: { status: 429, headers: { "retry-after": "15", "x-ratelimit-limit": "10" }, data: { detail: "Too many requests." } },
    })
  );

  // Subsequent GET in the reports bucket is short-circuited locally
  await assert.rejects(
    () => onReq({ url: "/reports/dashboard", method: "get", headers: {} }),
    (err) => err && err.code === "ERR_RATE_LIMIT_COOLDOWN" && err.response?.status === 429
  );

  // Unrelated bucket (/members -> general) continues without local cooldown block
  const allowedCfg = await onReq({ url: "/members", method: "get", headers: {} });
  assert.equal(allowedCfg.url, "/members");
  clientMod.resetRateLimitCooldown();
});

test("temporary block 429 short-circuits all GETs globally until reset", async () => {
  const { mocks, getRequestInterceptor, getResponseErrorInterceptor } = createMocks();
  const clientMod = loadTsWithMocks("src/services/api/client.ts", mocks);
  const onReq = getRequestInterceptor();
  const onErr = getResponseErrorInterceptor();
  clientMod.resetRateLimitCooldown();

  await assert.rejects(() =>
    onErr({
      isAxiosError: true,
      config: { url: "/reports/dashboard", method: "get", _sessionEpoch: 0 },
      response: {
        status: 429,
        headers: { "retry-after": "60", "x-ratelimit-limit": "0" },
        data: { detail: "Client temporarily blocked due to excessive requests. Please retry later." },
      },
    })
  );

  await assert.rejects(
    () => onReq({ url: "/members", method: "get", headers: {} }),
    (err) => err && err.code === "ERR_RATE_LIMIT_COOLDOWN" && err.response?.status === 429
  );

  clientMod.resetRateLimitCooldown();
  const recoveredCfg = await onReq({ url: "/members", method: "get", headers: {} });
  assert.equal(recoveredCfg.url, "/members");
});
