import { describe, expect, it } from "vitest";
import { defaultLocale, loadMessages, locales, NAMESPACES } from "./index";

/**
 * Invariant 5: every key exists in RU, KK and EN. A key present in one locale
 * only is the most common self-inflicted bug in this repo, and next-intl only
 * reports it at runtime, on the page that happens to render it.
 */

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

/** Top-level ICU argument names: `{name}`, `{count, plural, …}`. */
function argumentNames(message: string): string[] {
  const names = new Set<string>();
  for (const match of message.matchAll(/\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*[,}]/g)) {
    names.add(match[1]!);
  }
  return [...names].sort();
}

const others = locales.filter((l) => l !== defaultLocale);

describe.each(NAMESPACES)("messages/%s", (namespace) => {
  it.each(others)(`has the same keys in %s as in ${defaultLocale}`, async (locale) => {
    const base = flatten((await loadMessages(defaultLocale))[namespace] as Tree);
    const other = flatten((await loadMessages(locale))[namespace] as Tree);
    const missing = [...base.keys()].filter((k) => !other.has(k));
    const extra = [...other.keys()].filter((k) => !base.has(k));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it.each(locales)("has no empty strings in %s", async (locale) => {
    const flat = flatten((await loadMessages(locale))[namespace] as Tree);
    const empty = [...flat].filter(([, v]) => v.trim() === "").map(([k]) => k);
    expect(empty).toEqual([]);
  });

  it.each(others)(`uses the same placeholders in %s as in ${defaultLocale}`, async (locale) => {
    const base = flatten((await loadMessages(defaultLocale))[namespace] as Tree);
    const other = flatten((await loadMessages(locale))[namespace] as Tree);
    const mismatched = [...base]
      .filter(([k]) => other.has(k))
      .filter(([k, v]) => argumentNames(v).join() !== argumentNames(other.get(k)!).join())
      .map(([k]) => k);
    expect(mismatched).toEqual([]);
  });
});
