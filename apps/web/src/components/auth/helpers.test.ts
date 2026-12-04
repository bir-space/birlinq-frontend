import { describe, expect, it } from "vitest";
import { safeNext } from "./helpers";

describe("safeNext", () => {
  it("keeps same-origin paths with their query and hash", () => {
    expect(safeNext("/dashboard")).toBe("/dashboard");
    expect(safeNext("/kk/dashboard/qr/1?tab=a#x")).toBe("/kk/dashboard/qr/1?tab=a#x");
  });

  it("refuses empty and non-path values", () => {
    expect(safeNext(null)).toBeNull();
    expect(safeNext("")).toBeNull();
    expect(safeNext("dashboard")).toBeNull();
    expect(safeNext("https://evil.example/")).toBeNull();
    expect(safeNext("javascript:alert(1)")).toBeNull();
  });

  it("refuses protocol-relative and backslash hosts", () => {
    expect(safeNext("//evil.example")).toBeNull();
    expect(safeNext("/\\evil.example")).toBeNull();
    expect(safeNext("/a\\b")).toBeNull();
  });

  // The URL parser strips these before reading, turning "/\t/host" into
  // "//host" — the open redirect this guards against.
  it.each(["\t", "\n", "\r", "\u0000", "\u007f"])(
    "refuses a control character (%j) anywhere in the value",
    (ch) => {
      expect(safeNext(`/${ch}/evil.example`)).toBeNull();
      expect(safeNext(`/dashboard${ch}`)).toBeNull();
    }
  );

  it("normalises dot segments without leaving the origin", () => {
    expect(safeNext("/a/../../evil.example")).toBe("/evil.example");
  });
});
