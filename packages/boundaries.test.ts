import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The shared packages stay platform-free (CLAUDE.md, docs/architecture/monorepo.md):
 * no Next.js, no React Native or Expo, no DOM or browser storage, no
 * `process.env`. Configuration arrives through `configureApi` and the Platform
 * contract instead. `packages/tokens` is a build-time Node helper and is not
 * shared runtime code, so it is not checked.
 */

const PACKAGES = ["api", "core", "i18n", "platform"];

const FORBIDDEN_IMPORT =
  /(?:from\s+|import\s*\(\s*|require\s*\(\s*)["'](next(?:\/[^"']*)?|next-intl(?:\/[^"']*)?|react-dom(?:\/[^"']*)?|react-native(?:[-/][^"']*)?|expo(?:[-/][^"']*)?|@expo\/[^"']*)["']/g;

const FORBIDDEN_GLOBAL =
  /\b(process\.env|localStorage|sessionStorage|window\.|document\.|navigator\.)/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Comments may name what the code deliberately avoids; only code counts. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
}

describe.each(PACKAGES)("packages/%s", (pkg) => {
  const root = join(__dirname, pkg, "src");
  const files = sourceFiles(root);

  it("has source files to check", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("imports nothing platform-specific and reads no platform globals", () => {
    const violations = files.flatMap((file) => {
      const code = stripComments(readFileSync(file, "utf8"));
      const hits = [
        ...[...code.matchAll(FORBIDDEN_IMPORT)].map((m) => m[1]),
        ...[...code.matchAll(FORBIDDEN_GLOBAL)].map((m) => m[1]),
      ];
      return hits.map((hit) => `${relative(root, file)}: ${hit}`);
    });
    expect(violations).toEqual([]);
  });
});
