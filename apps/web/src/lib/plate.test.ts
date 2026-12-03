import { describe, expect, it } from "vitest";
import { normalizePlate } from "./plate";

describe("normalizePlate", () => {
  it("upper-cases and strips separators", () => {
    expect(normalizePlate("123 abc-02")).toBe("123ABC02");
  });

  it("leaves a canonical plate untouched", () => {
    expect(normalizePlate("123ABC02")).toBe("123ABC02");
  });

  it("drops Cyrillic look-alikes typed on a Russian layout (current behaviour)", () => {
    expect(normalizePlate("123АВС02")).toBe("12302");
  });

  it("returns an empty string for input with nothing to keep", () => {
    expect(normalizePlate(" - . ")).toBe("");
  });
});
