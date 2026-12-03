import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

// FE-019. eslint-config-next 15 ships in the legacy format; FlatCompat adapts
// it. Run as `eslint .` rather than `next lint`, which Next 15.5 deprecates.
const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const config = [
  {
    ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts", "public/**"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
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
      // Every <img> here is a user upload served by the backend, a blob: preview
      // or a data: QR code. next/image would need an optimizer in front of the
      // backend host and buys nothing for a blob or data URL.
      "@next/next/no-img-element": "off",
    },
  },
];

export default config;
