import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, apiFetch } from "./client";
import { configureApi, type TokenStore } from "./config";
import type { AuthResponse } from "./types";

/**
 * Invariant 3: single-flight refresh-and-retry on 401. The refresh token is
 * dropped only when the backend says it is dead (a 4xx), never because the
 * backend or the network had a bad moment.
 */

const BASE = "https://api.test/api/v1";
const OLD_ACCESS = "old-access-".padEnd(64, "x");
const NEW_ACCESS = "new-access-".padEnd(64, "y");
const REFRESH = "r".repeat(64);
const NEW_REFRESH = "n".repeat(64);

function memoryStore(): TokenStore & { session: AuthResponse | null; access: string | null; refresh: string | null } {
  return {
    session: null,
    access: OLD_ACCESS,
    refresh: REFRESH,
    getAccessToken() {
      return this.access;
    },
    getRefreshToken() {
      return this.refresh;
    },
    setSession(auth) {
      this.session = auth;
      this.access = auth.tokens.access_token;
      this.refresh = auth.tokens.refresh_token;
    },
    clear() {
      this.access = null;
      this.refresh = null;
    },
    hasSession() {
      return this.refresh !== null;
    },
  };
}

function json(status: number, body: unknown): Response {
  return new Response(body === null ? "" : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "X-Request-Id": "req-1" },
  });
}

const refreshed = () =>
  json(200, {
    user: { id: "u-1" },
    tokens: { access_token: NEW_ACCESS, refresh_token: NEW_REFRESH, expires_in: 900 },
  });

type Call = { url: string; init: RequestInit };

let store: ReturnType<typeof memoryStore>;
let calls: Call[];

/** Route each request through `handler`; record what was sent. */
function serve(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return handler(url, init);
    })
  );
}

const header = (c: Call, name: string) =>
  (c.init.headers as Record<string, string>)[name];
const isRefresh = (url: string) => url.endsWith("/auth/refresh");
const bearer = (init: RequestInit) =>
  (init.headers as Record<string, string>)["Authorization"];

beforeEach(() => {
  store = memoryStore();
  calls = [];
  configureApi({ baseUrl: BASE, tokenStore: store });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  // client.ts releases its single-flight slot on a 0 ms timer.
  await new Promise((r) => setTimeout(r, 0));
});

describe("apiFetch — refresh on 401", () => {
  it("refreshes once and retries with the new token", async () => {
    serve((url, init) => {
      if (isRefresh(url)) return refreshed();
      return bearer(init) === `Bearer ${NEW_ACCESS}` ? json(200, { ok: true }) : json(401, null);
    });

    await expect(apiFetch("/auth/me", { auth: true })).resolves.toEqual({ ok: true });
    expect(calls.map((c) => c.url)).toEqual([
      `${BASE}/auth/me`,
      `${BASE}/auth/refresh`,
      `${BASE}/auth/me`,
    ]);
    expect(JSON.parse(calls[1]!.init.body as string)).toEqual({ refresh_token: REFRESH });
    expect(store.refresh).toBe(NEW_REFRESH);
  });

  it("shares one refresh between concurrent 401s", async () => {
    serve((url, init) => {
      if (isRefresh(url)) return refreshed();
      return bearer(init) === `Bearer ${NEW_ACCESS}` ? json(200, { url }) : json(401, null);
    });

    const results = await Promise.all([
      apiFetch("/a", { auth: true }),
      apiFetch("/b", { auth: true }),
      apiFetch("/c", { auth: true }),
    ]);

    expect(results).toEqual([{ url: `${BASE}/a` }, { url: `${BASE}/b` }, { url: `${BASE}/c` }]);
    expect(calls.filter((c) => isRefresh(c.url))).toHaveLength(1);
  });

  it("sends the same Idempotency-Key on the retry", async () => {
    serve((url, init) => {
      if (isRefresh(url)) return refreshed();
      return bearer(init) === `Bearer ${NEW_ACCESS}` ? json(201, { id: 1 }) : json(401, null);
    });

    await apiFetch("/qr/activate", { method: "POST", auth: true, body: {}, idempotencyKey: "key-1" });
    const writes = calls.filter((c) => !isRefresh(c.url));
    expect(writes).toHaveLength(2);
    expect(writes.map((c) => header(c, "Idempotency-Key"))).toEqual(["key-1", "key-1"]);
  });

  it("does not loop when the retry is rejected too", async () => {
    serve((url) => (isRefresh(url) ? refreshed() : json(401, { code: "TOKEN_INVALID" })));

    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({
      status: 401,
      code: "TOKEN_INVALID",
    });
    expect(calls).toHaveLength(3);
  });

  it("does not refresh a public request", async () => {
    serve(() => json(401, { code: "UNAUTHENTICATED" }));
    await expect(apiFetch("/public/q/ABC")).rejects.toBeInstanceOf(ApiRequestError);
    expect(calls).toHaveLength(1);
  });

  it("clears the session without calling the backend when there is no refresh token", async () => {
    store.refresh = null;
    serve(() => json(401, null));
    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
    expect(store.access).toBeNull();
  });

  it("refreshes again after a 401 that found no refresh token (owner signed back in)", async () => {
    store.refresh = null;
    serve((url, init) => {
      if (isRefresh(url)) return refreshed();
      return bearer(init) === `Bearer ${NEW_ACCESS}` ? json(200, { ok: true }) : json(401, null);
    });
    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    await new Promise((r) => setTimeout(r, 0));

    // Signed in again in the same tab; later the access token expires.
    store.access = OLD_ACCESS;
    store.refresh = REFRESH;
    await expect(apiFetch("/auth/me", { auth: true })).resolves.toEqual({ ok: true });
    expect(calls.filter((c) => isRefresh(c.url))).toHaveLength(1);
  });

  it.each([
    ["revoked", 401, "INVALID_REFRESH_TOKEN"],
    ["expired", 401, "REFRESH_TOKEN_EXPIRED"],
    ["reused (theft detection)", 401, "REFRESH_TOKEN_STOLEN"],
    ["rejected as invalid", 422, "VALIDATION_ERROR"],
  ])("drops the session when the refresh token is %s", async (_label, status, code) => {
    serve((url) => (isRefresh(url) ? json(status, { code }) : json(401, null)));
    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(store.refresh).toBeNull();
  });

  // The backend has most likely rotated already; the old token would trip
  // theft detection and end every session of the account.
  it("drops the session when a 200 refresh is JSON cut short", async () => {
    serve((url) =>
      isRefresh(url)
        ? new Response('{"tokens":{"access_tok', {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        : json(401, null)
    );
    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(store.refresh).toBeNull();
  });

  it("drops the session when a 200 refresh carries no usable tokens", async () => {
    serve((url) => (isRefresh(url) ? json(200, { user: { id: "u-1" } }) : json(401, null)));
    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(store.refresh).toBeNull();
  });

  it.each([
    ["the network fails", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the backend answers 500", () => json(500, { code: "SERVER_ERROR" })],
    ["a proxy answers 502", () => new Response("<html>Bad Gateway</html>", { status: 502 })],
    ["the backend answers 503", () => json(503, null)],
    ["the refresh is rate-limited (429)", () => json(429, { code: "RATE_LIMITED" })],
    ["a captive portal answers 200 with HTML", () => new Response("<html>Login to Wi-Fi</html>", { status: 200 })],
  ])("keeps the session when %s", async (_label, refreshResponse) => {
    serve((url) => (isRefresh(url) ? refreshResponse() : json(401, null)));
    await expect(apiFetch("/auth/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(store.refresh).toBe(REFRESH);
  });
});

describe("apiFetch — errors", () => {
  it("rejects a 2xx whose body is not JSON instead of resolving null", async () => {
    serve(() => new Response("<html>Portal</html>", { status: 200, headers: { "X-Request-Id": "req-7" } }));
    await expect(apiFetch("/x")).rejects.toMatchObject({
      status: 200,
      code: "MALFORMED_RESPONSE",
      requestId: "req-7",
    });
  });

  it("resolves an empty 2xx (204) as null", async () => {
    serve(() => new Response(null, { status: 204 }));
    await expect(apiFetch("/x")).resolves.toBeNull();
  });

  it("falls back to the X-Request-Id header when the body is not our envelope", async () => {
    serve(() => new Response("<html>oops</html>", { status: 500, headers: { "X-Request-Id": "req-9" } }));
    await expect(apiFetch("/x")).rejects.toMatchObject({
      status: 500,
      code: "UNKNOWN",
      requestId: "req-9",
    });
  });

  it("does not set Content-Type on a multipart body", async () => {
    serve(() => json(200, {}));
    await apiFetch("/upload", { method: "POST", body: new FormData() });
    expect(header(calls[0]!, "Content-Type")).toBeUndefined();
  });
});
