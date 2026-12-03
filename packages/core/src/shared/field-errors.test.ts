import { describe, expect, it } from "vitest";
import { detailsToFieldErrors } from "./field-errors";

describe("detailsToFieldErrors", () => {
  it("returns an empty map when there are no details", () => {
    expect(detailsToFieldErrors()).toEqual({});
    expect(detailsToFieldErrors({})).toEqual({});
  });

  it("takes the first message of a Laravel message array", () => {
    expect(
      detailsToFieldErrors({ email: ["Email is taken.", "Email is invalid."] })
    ).toEqual({ email: "Email is taken." });
  });

  it("accepts a bare string message", () => {
    expect(detailsToFieldErrors({ phone: "Bad phone." })).toEqual({
      phone: "Bad phone.",
    });
  });

  it("keeps a nested key whole and under its last segment", () => {
    expect(
      detailsToFieldErrors({ "contact.display_name": ["Required."] })
    ).toEqual({
      "contact.display_name": "Required.",
      display_name: "Required.",
    });
  });

  it("keeps an indexed key whole and under its last segment", () => {
    expect(detailsToFieldErrors({ "socials.0.url": ["Bad URL."] })).toEqual({
      "socials.0.url": "Bad URL.",
      url: "Bad URL.",
    });
  });

  it("skips values that carry no message", () => {
    expect(
      detailsToFieldErrors({ a: [], b: [42], c: null, d: { nested: "x" } })
    ).toEqual({});
  });
});
