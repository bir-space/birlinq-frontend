import type { MetadataRoute } from "next";

/**
 * Deliberately no `Disallow` (FE-019). Private routes carry an
 * `X-Robots-Tag: noindex` header from next.config.ts; a crawler blocked by
 * robots.txt never fetches the page, never sees that header, and can still
 * index the bare URL from an inbound link.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
  };
}
