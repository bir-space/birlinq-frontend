import { describe, expect, it } from "vitest";
import { formatPlate, isKzPlate, normalizePlate, parseKzPlate } from "./plate";

describe("normalizePlate", () => {
  it("upper-cases and strips separators", () => {
    expect(normalizePlate("123 abc-02")).toBe("123ABC02");
  });

  it("leaves a canonical plate untouched", () => {
    expect(normalizePlate("123ABC02")).toBe("123ABC02");
  });

  it("turns Cyrillic look-alikes typed on a Russian layout into latin", () => {
    expect(normalizePlate("123АВС02")).toBe("123ABC02");
    expect(normalizePlate("777 хус 17")).toBe("777XYC17");
    expect(normalizePlate("001 мкт 01")).toBe("001MKT01");
  });

  it("maps the Kazakh look-alikes Ү and І", () => {
    expect(normalizePlate("123ҮІА02")).toBe("123YIA02");
  });

  it("drops Cyrillic letters with no latin twin", () => {
    expect(normalizePlate("123ЖЩА02")).toBe("123A02");
  });

  it("returns an empty string for input with nothing to keep", () => {
    expect(normalizePlate(" - . ")).toBe("");
  });

  it("caps the result at the backend limit of 20 characters", () => {
    expect(normalizePlate("A".repeat(30))).toHaveLength(20);
  });
});

describe("parseKzPlate", () => {
  it("reads a private plate", () => {
    expect(parseKzPlate("123ABC02")).toEqual({
      digits: "123",
      letters: "ABC",
      region: "02",
      kind: "private",
    });
  });

  it("reads a legal-entity plate", () => {
    expect(parseKzPlate("123AB02")).toEqual({
      digits: "123",
      letters: "AB",
      region: "02",
      kind: "legal",
    });
  });

  it("reads a plate typed with spaces and Cyrillic", () => {
    expect(parseKzPlate("123 авс 02")?.letters).toBe("ABC");
  });

  it.each(["01", "17", "18", "19", "20"])("accepts region %s", (region) => {
    expect(isKzPlate(`123ABC${region}`)).toBe(true);
  });

  it.each(["00", "21", "99"])("rejects region %s", (region) => {
    expect(isKzPlate(`123ABC${region}`)).toBe(false);
  });

  it.each([
    ["a Russian plate", "A123BC77"],
    ["a Russian plate with a three-digit region", "A123BC777"],
    ["a 1993-standard plate", "A123BCD"],
    ["too few digits", "12ABC02"],
    ["too many letters", "123ABCD02"],
    ["one letter", "123A02"],
    ["empty", ""],
  ])("does not recognise %s", (_label, value) => {
    expect(parseKzPlate(value)).toBeNull();
  });
});

describe("formatPlate", () => {
  it("spaces a private plate as printed", () => {
    expect(formatPlate("123ABC02")).toBe("123 ABC 02");
  });

  it("spaces a legal-entity plate as printed", () => {
    expect(formatPlate("123AB02")).toBe("123 AB 02");
  });

  it("shows any other layout exactly as stored", () => {
    expect(formatPlate("A123BC77")).toBe("A123BC77");
  });
});
