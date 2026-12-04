import { describe, expect, it } from "vitest";
import { mailtoHref } from "./hrefs";

describe("mailtoHref", () => {
  it("links a plain address", () => {
    expect(mailtoHref("  owner@example.kz ")).toBe("mailto:owner@example.kz");
    expect(mailtoHref("first.last+tag@sub.example.com")).toBe(
      "mailto:first.last%2Btag@sub.example.com"
    );
  });

  // Anything after "?" becomes mail headers (to, cc, bcc, subject, body)
  // in the visitor's draft.
  it.each([
    "?to=a%40evil.example&subject=x&body=y@evil.example",
    "me@evil.example?bcc=boss@corp.example",
    "me@evil.example&cc=x@y.z",
    "me@evil.example#frag",
    "a,b@evil.example",
    "a b@evil.example",
    "me@evil.example\nbcc=x@y.z",
    "me@evil.example\r\nbcc:x@y.z",
    "no-at-sign",
    "@evil.example",
    "me@nodot",
  ])("renders %j as text, not a link", (value) => {
    expect(mailtoHref(value)).toBeNull();
  });
});
