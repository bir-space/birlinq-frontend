import type { MetadataRoute } from "next";
import { isSiteIndexable, siteOrigin } from "@/lib/seo";

/**
 * Deliberately no `Disallow` (FE-019). Private routes carry an
 * `X-Robots-Tag: noindex` header from next.config.ts; a crawler blocked by
 * robots.txt never fetches the page, never sees that header, and can still
 * index the bare URL from an inbound link. That holds before launch too
 * (FE-021): the site-wide `noindex` only works if crawlers can read it.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    ...(isSiteIndexable() ? { sitemap: `${siteOrigin()}/sitemap.xml` } : {}),
  };
}
