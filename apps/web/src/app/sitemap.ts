import type { MetadataRoute } from "next";
import { locales } from "@birlinq/i18n";
import { isSiteIndexable, localizedPath, siteOrigin } from "@/lib/seo";
import privacy from "@/content/legal/privacy.ru.json";
import terms from "@/content/legal/terms.ru.json";
import offer from "@/content/legal/offer.ru.json";
import consent from "@/content/legal/consent.ru.json";

/**
 * Indexable pages only (FE-019, FE-021): the landing and the guide in every
 * locale, the legal documents at their RU URL — the KK and EN copies are
 * canonical to it. Empty until launch, so nothing invites a crawl.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!isSiteIndexable()) return [];
  const origin = siteOrigin();
  const url = (locale: string, path: string) => `${origin}${localizedPath(locale, path)}`;

  const translated = ["/", "/guide"].flatMap((path) =>
    locales.map((locale) => ({
      url: url(locale, path),
      alternates: {
        languages: Object.fromEntries(locales.map((l) => [l, url(l, path)])),
      },
    }))
  );

  const legal = [
    ["/privacy", privacy.updated],
    ["/terms", terms.updated],
    ["/offer", offer.updated],
    ["/consent", consent.updated],
  ].map(([path, updated]) => ({ url: url("ru", path), lastModified: updated }));

  return [...translated, ...legal];
}
