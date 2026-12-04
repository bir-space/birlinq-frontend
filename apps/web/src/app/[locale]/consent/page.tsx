import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalPage } from "@/components/legal/LegalPage";
import { untranslatedAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "legal" });
  return {
    title: t("docs.consent"),
    description: t("descriptions.consent"),
    alternates: untranslatedAlternates("/consent"),
  };
}

export default async function ConsentRoute({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  return <LegalPage doc="consent" locale={locale} />;
}
