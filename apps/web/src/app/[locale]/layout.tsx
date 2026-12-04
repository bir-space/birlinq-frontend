import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { WebPlatform } from "@/lib/platform";
import { AuthProvider } from "@/lib/auth/auth-provider";
import { isSiteIndexable } from "@/lib/seo";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  display: "swap",
  variable: "--font-inter",
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  // Fallbacks for pages without their own, in the page's language. An
  // unknown locale is answered by notFound() below; it still needs a title.
  const t = await getTranslations({
    locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    namespace: "landing.meta",
  });
  return {
  // Absolute base for OpenGraph and canonical URLs. Inlined at build time,
  // so a production bundle has to be built with NEXT_PUBLIC_APP_URL set;
  // the fallback only keeps `next dev` and local builds from throwing.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ),
  title: {
    default: t("title"),
    template: "%s · birlinq",
  },
  description: t("description"),
  // Pre-launch (FE-021): every page, until the build sets SITE_INDEXABLE=true.
  // next.config.ts sends the same as a header.
  ...(isSiteIndexable() ? {} : { robots: { index: false, follow: false } }),
  manifest: "/manifest.webmanifest",
  // iOS reads these when the site is added to the Home Screen, which is the
  // only way push works there at all.
  appleWebApp: {
    capable: true,
    title: "birlinq",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/apple-touch-icon.png",
  },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  return (
    <html lang={locale} className={inter.variable}>
      <body className="font-sans">
        <NextIntlClientProvider>
          <WebPlatform>
            <AuthProvider>{children}</AuthProvider>
          </WebPlatform>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
