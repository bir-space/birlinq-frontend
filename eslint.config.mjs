import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

// FE-019, FE-020. One config for the repo, run from the root as
// `eslint --max-warnings 0 .`. eslint-config-next 15 ships in the legacy
// format; FlatCompat adapts it.
const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

/** Scope a legacy-format preset to some files only. */
const scoped = (files, ...presets) =>
  compat.extends(...presets).map((config) => ({ ...config, files }));

const WEB = ["apps/web/**/*.{ts,tsx,js,mjs}"];
const PACKAGES = ["packages/**/*.{ts,tsx}"];

const config = [
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/out/**",
      "**/next-env.d.ts",
      "apps/web/public/**",
      "apps/web/test-results/**",
      "apps/web/playwright-report/**",
      // Expo has its own lint preset (eslint-config-expo); not adopted yet.
      "apps/mobile/**",
      // Build-time Node helper for the Tailwind theme, CommonJS.
      "packages/tokens/**",
    ],
  },

  // The web app: Next's full preset.
  ...scoped(WEB, "next/core-web-vitals", "next/typescript"),
  {
    files: WEB,
    settings: { next: { rootDir: "apps/web/" } },
    rules: {
      // Every <img> here is a user upload served by the backend, a blob:
      // preview or a data: QR code. next/image would need an optimizer in
      // front of the backend host and buys nothing for a blob or data URL.
      "@next/next/no-img-element": "off",
    },
  },

  // Shared packages: TypeScript and the rules of hooks, nothing Next-specific
  // (they must not import Next at all — packages/boundaries.test.ts).
  ...scoped(PACKAGES, "next/typescript", "plugin:react-hooks/recommended"),

  {
    files: [...WEB, ...PACKAGES],
    rules: {
      // A leading underscore marks a parameter kept for the signature (the
      // /mock endpoints mirror the real ones argument for argument).
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
];

export default config;
