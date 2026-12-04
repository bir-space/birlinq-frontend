import { describe, expect, it } from "vitest";
import {
  isSiteIndexable,
  localizedPath,
  translatedAlternates,
  untranslatedAlternates,
} from "./seo";

describe("isSiteIndexable", () => {
  it("opens the site only for the exact string true", () => {
    expect(isSiteIndexable({ SITE_INDEXABLE: "true" })).toBe(true);
    for (const value of [undefined, "", "false", "1", "TRUE", "yes", " true"]) {
      expect(isSiteIndexable({ SITE_INDEXABLE: value })).toBe(false);
    }
  });
});

describe("alternates", () => {
  it("leaves the default locale unprefixed", () => {
    expect(localizedPath("ru", "/")).toBe("/");
    expect(localizedPath("ru", "/guide")).toBe("/guide");
    expect(localizedPath("kk", "/")).toBe("/kk");
    expect(localizedPath("en", "/guide")).toBe("/en/guide");
  });

  it("links every translation and an x-default", () => {
    expect(translatedAlternates("kk", "/guide")).toEqual({
      canonical: "/kk/guide",
      languages: { ru: "/guide", kk: "/kk/guide", en: "/en/guide", "x-default": "/guide" },
    });
  });

  it("points untranslated pages at the default-locale URL", () => {
    expect(untranslatedAlternates("/privacy")).toEqual({ canonical: "/privacy" });
  });
});
