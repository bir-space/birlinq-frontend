import type { Metadata } from "next";
import { defaultLocale, locales } from "@birlinq/i18n";

/**
 * Pre-launch switch (FE-021). Only the exact string "true" opens the site to
 * search engines; anything else — unset included — keeps every page
 * `noindex, nofollow`. A server variable read at `next build`: headers and
 * prerendered pages are fixed then, so changing it needs a rebuild.
 */
export function isSiteIndexable(env: Record<string, string | undefined> = process.env): boolean {
  return env.SITE_INDEXABLE === "true";
}

/** Absolute origin for sitemap entries — the same base as `metadataBase`. */
export function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * The URL path of `path` in `locale`: the default locale has no prefix
 * (`localePrefix: "as-needed"`). `path` is "/" or starts with "/".
 */
export function localizedPath(locale: string, path: string): string {
  if (locale === defaultLocale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** Canonical + hreflang for a page translated into every locale. */
export function translatedAlternates(locale: string, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l] = localizedPath(l, path);
  languages["x-default"] = localizedPath(defaultLocale, path);
  return { canonical: localizedPath(locale, path), languages };
}

/**
 * Canonical for a page whose body exists in the default locale only (the
 * legal documents, FE-013): every locale points at that one URL, and no
 * hreflang — the copies are duplicates, not translations.
 */
export function untranslatedAlternates(path: string): Metadata["alternates"] {
  return { canonical: localizedPath(defaultLocale, path) };
}
