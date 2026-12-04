"use client";

import type { MouseEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { locales } from "@birlinq/i18n";

const labels: Record<string, string> = {
  ru: "Рус",
  kk: "Қаз",
  en: "Eng",
};

/**
 * Real links, so every language version of a page is reachable by a crawler
 * from the HTML (a button was not, and left `/kk` and `/en` without one
 * inbound link).
 *
 * The href carries the path only — that is the page a crawler should see.
 * A click keeps the query and hash as well: the activation link
 * (`?code=&token=`), a reset link (`?token=`) and `?next=` live there, and
 * dropping them sent a visitor who switched language to an empty form.
 * `useSearchParams` is not used for this on purpose: it would force every
 * statically rendered page under a Suspense boundary.
 */
export function LangSwitcher({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("common");

  const switchKeepingQuery = (event: MouseEvent<HTMLAnchorElement>, l: string) => {
    const { search, hash } = window.location;
    if (!search && !hash) return; // the plain link is already right
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.replace(`${pathname}${search}${hash}`, { locale: l });
  };

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-full border border-line bg-card/60 p-1 ${className}`}
      role="group"
      aria-label={t("language")}
    >
      {locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          replace
          hrefLang={l}
          aria-current={l === locale ? "true" : undefined}
          onClick={(event) => switchKeepingQuery(event, l)}
          className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
            l === locale
              ? "bg-white text-ink-900"
              : "text-muted hover:text-white"
          }`}
        >
          {labels[l]}
        </Link>
      ))}
    </div>
  );
}
