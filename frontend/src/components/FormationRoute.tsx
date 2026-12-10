import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { ACADEMY_NAME, ACADEMY_PATH, formationHref, type Academy } from "@/lib/academies";
import { getFormation, getFormations } from "@/lib/formations";
import { localizeFormation } from "@/lib/formation-i18n";
import { getDictionary } from "@/lib/i18n/server";
import { getSeoSettings, jsonLd, siteUrl } from "@/lib/seo";
import { brandIdentity, getSiteSettings } from "@/lib/settings";
import { FormationPage } from "./FormationPage";
import { Unavailable } from "./Unavailable";

/** Page d'une formation : même adresse (Accueil / Académie / Formation) et même contenu pour les deux académies. */
export async function FormationRoute({ slug, academy }: { slug: string; academy: Academy }) {
  await connection();
  const [f, all] = await Promise.all([getFormation(slug), getFormations(academy)]);
  if (f === null) notFound();
  if (f === "unavailable") return <Unavailable />;
  if (f.academy !== academy) permanentRedirect(formationHref(f));
  // Fiche « cours » pour Google : nom, description, organisme et prix, dans la langue du visiteur.
  const [{ locale, t }, settings] = await Promise.all([getDictionary(), getSiteSettings()]);
  const text = localizeFormation(f, locale);
  const url = (path: string) => new URL(path, siteUrl()).href;
  const course = jsonLd({
    "@type": "Course",
    name: text.name,
    description: text.summary || text.headline,
    url: url(formationHref(f)),
    inLanguage: locale,
    ...(f.coverUrl ? { image: url(f.coverUrl) } : {}),
    ...(f.durationLabel ? { timeRequired: f.durationLabel } : {}),
    // Prochaine session : date affichée par Google et reprise par les assistants IA.
    ...(f.nextSessionDate ? { hasCourseInstance: { "@type": "CourseInstance", courseMode: "Onsite", startDate: f.nextSessionDate, location: { "@type": "Place", name: brandIdentity(settings).siteName, address: { "@type": "PostalAddress", addressCountry: "TN" } } } } : {}),
    provider: { "@type": "EducationalOrganization", name: brandIdentity(settings).siteName, url: siteUrl() },
    ...(f.priceTnd ? { offers: { "@type": "Offer", category: "Paid", price: f.priceTnd, priceCurrency: "TND" } } : {}),
  });
  // Fil d'Ariane : Accueil › Académie › Formation.
  const breadcrumb = jsonLd({
    "@type": "BreadcrumbList",
    itemListElement: [
      { name: t.nav.home, item: url("/") },
      { name: ACADEMY_NAME[f.academy], item: url(ACADEMY_PATH[f.academy]) },
      { name: text.name, item: url(formationHref(f)) },
    ].map((step, index) => ({ "@type": "ListItem", position: index + 1, ...step })),
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: course }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumb }} />
      <FormationPage f={f} others={(all ?? []).filter((o) => o.slug !== f.slug)} />
    </>
  );
}

export async function formationMetadata(slug: string): Promise<Metadata> {
  const [source, { locale, t }, seo] = await Promise.all([getFormation(slug), getDictionary(), getSeoSettings()]);
  if (!source || source === "unavailable") return { title: t.common.formations };
  const f = localizeFormation(source, locale);
  // Titre et description saisis dans admin › SEO, sinon le nom et le résumé de la formation.
  const saved = seo.formations?.[String(source.id)]?.[locale] ?? {};
  const title = saved.title?.trim() || t.pages.formation.imageAlt(f.name);
  const description = saved.description?.trim() || f.summary || f.headline;
  const path = formationHref(f);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", title, description, url: path, ...(f.coverUrl ? { images: [f.coverUrl] } : {}) },
  };
}

/** Anciennes adresses (/formations/pilates, /pilates…) : redirigées vers la page de la formation. */
export async function LegacyFormationRedirect({ slug }: { slug: string }) {
  await connection();
  const f = await getFormation(slug);
  if (f === null) notFound();
  if (f === "unavailable") return <Unavailable />;
  permanentRedirect(formationHref(f));
}
