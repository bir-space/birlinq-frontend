import { describe, expect, it } from "vitest";
import { isUsableToken, normalizeAuthResponse } from "./auth-normalize";

const ACCESS = "a".repeat(200);
const REFRESH = "f".repeat(64);
const USER = { id: "0190a1b2-0000-7000-8000-000000000001" };

describe("isUsableToken", () => {
  it("accepts a string of at least 32 characters", () => {
    expect(isUsableToken("x".repeat(32))).toBe(true);
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["a number", 12345],
    ["an empty string", ""],
    ["a short string", "x".repeat(31)],
    ['the string "undefined"', "undefined"],
    ['the string "null"', "null"],
  ])("rejects %s", (_label, value) => {
    expect(isUsableToken(value)).toBe(false);
  });
});

describe("normalizeAuthResponse", () => {
  it("reads the current nested shape", () => {
    const out = normalizeAuthResponse({
      user: USER,
      tokens: {
        access_token: ACCESS,
        refresh_token: REFRESH,
        token_type: "Bearer",
        expires_in: 900,
      },
    });
    expect(out).toEqual({
      user: USER,
      tokens: {
        access_token: ACCESS,
        refresh_token: REFRESH,
        token_type: "Bearer",
        expires_in: 900,
      },
    });
  });

  it("still reads the older flat shape, so a rolled-back backend keeps sign-in working", () => {
    const out = normalizeAuthResponse({
      user: USER,
      access_token: ACCESS,
      refresh_token: REFRESH,
    });
    expect(out?.tokens.access_token).toBe(ACCESS);
    expect(out?.tokens.refresh_token).toBe(REFRESH);
  });

  it("defaults token_type and expires_in when the backend omits them", () => {
    const out = normalizeAuthResponse({
      user: USER,
      tokens: { access_token: ACCESS, refresh_token: REFRESH, expires_in: "900" },
    });
    expect(out?.tokens.token_type).toBe("Bearer");
    expect(out?.tokens.expires_in).toBe(900);
  });

  it.each([
    ["no body", undefined],
    ["a string body", "ok"],
    ["no tokens", { user: USER }],
    ["a missing refresh token", { user: USER, tokens: { access_token: ACCESS } }],
    [
      'a refresh token of "undefined"',
      { user: USER, tokens: { access_token: ACCESS, refresh_token: "undefined" } },
    ],
    ["no user", { tokens: { access_token: ACCESS, refresh_token: REFRESH } }],
    [
      "a user without an id",
      { user: {}, tokens: { access_token: ACCESS, refresh_token: REFRESH } },
    ],
  ])("returns null for %s instead of persisting garbage", (_label, body) => {
    expect(normalizeAuthResponse(body)).toBeNull();
  });
});
