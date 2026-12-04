import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { defaultLocale, locales } from "@birlinq/i18n";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Route prefixes that must never be indexed (FE-019): the cabinet, the /mock
 * tree, the auth and activation flows, and the per-sticker / per-card pages a
 * visitor reaches from paper (FE-014). Only the landing, the guide and the
 * legal pages are left indexable.
 *
 * A response header rather than `metadata.robots`: most of these pages are
 * client components, which cannot export metadata, and a header also covers a
 * route added under one of these prefixes later without anyone remembering.
 */
const NOINDEX_PREFIXES = [
  "dashboard",
  "mock",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify-email",
  "activate",
  "q",
  "p",
];

/**
 * Pre-launch (FE-021): unless the build sets `SITE_INDEXABLE=true`, every
 * response is `noindex, nofollow`. Same rule as `lib/seo.ts`, repeated here
 * because the config is loaded before the app's path aliases exist.
 */
const siteIndexable = process.env.SITE_INDEXABLE === "true";

const prefixed = locales.filter((l) => l !== defaultLocale).join("|");
const routes = NOINDEX_PREFIXES.join("|");
const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship as TypeScript source, so Next compiles them itself.
  transpilePackages: ["@birlinq/api", "@birlinq/core", "@birlinq/i18n", "@birlinq/platform"],
  // Lint is `npm run lint` from the repo root (one config for apps/web and
  // packages/*, FE-020); `next build` running it again from apps/web would
  // resolve that config against the wrong directory.
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    if (!siteIndexable) {
      return [{ source: "/:path*", headers: noindex }];
    }
    return [
      // The default locale has no URL prefix (`localePrefix: "as-needed"`).
      { source: `/:route(${routes})/:path*`, headers: noindex },
      { source: `/:locale(${prefixed})/:route(${routes})/:path*`, headers: noindex },
    ];
  },
};

export default withNextIntl(nextConfig);
