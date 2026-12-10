import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { formationHref, type Academy } from "@/lib/academies";
import { localize, type Translations } from "@/lib/formation-i18n";
import { LOCALES } from "@/lib/i18n/config";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { applyOverrides } from "@/lib/i18n/overrides";
import { homeSeo, siteUrl } from "@/lib/seo";
import { SEO_PAGES, isWeakAlt, seoFallback, type SeoSettings } from "@/lib/seo-pages";
import { apiFetch, teamLoginUrl } from "@/lib/session";
import { brandIdentity, getSiteSettings, getTextOverrides } from "@/lib/settings";
import type { AdminMedia } from "../medias/MediaCard";
import { SeoEditor, type SeoDefaults } from "./SeoEditor";

export const metadata: Metadata = { title: "SEO · Espace admin" };

type FormationSummary = { id: number; slug: string; academy: Academy; name: string; summary: string; headline: string; status: string; translations?: Translations };

/** Référencement du site : Google Search Console, titres et descriptions des pages, textes des images. */
export default async function AdminSeoPage() {
  const [seoRes, mediaRes, formationsRes, settings, overrides] = await Promise.all([
    apiFetch("/api/admin/settings/seo").catch(() => null),
    apiFetch("/api/admin/media?type=image").catch(() => null),
    apiFetch("/api/admin/formations").catch(() => null),
    getSiteSettings(),
    getTextOverrides(),
  ]);
  if (seoRes?.status === 401) redirect(teamLoginUrl("/admin/seo"));
  const seo = seoRes?.ok ? ((await seoRes.json()) as { value: SeoSettings }).value : null;
  const images = mediaRes?.ok ? ((await mediaRes.json()) as { media: AdminMedia[] }).media.filter((m) => m.type === "image") : null;
  const formations = formationsRes?.ok ? ((await formationsRes.json()) as { formations: FormationSummary[] }).formations : null;

  // Textes repris quand un champ reste vide : ceux du site, dans chaque langue.
  const dictionary = Object.fromEntries(LOCALES.map((locale) => [locale, applyOverrides(dictionaries[locale], overrides[locale])])) as Record<(typeof LOCALES)[number], ReturnType<typeof applyOverrides>>;
  const defaults = Object.fromEntries(
    SEO_PAGES.map(({ key }) => [
      key,
      Object.fromEntries(LOCALES.map((locale) => [locale, seoFallback(key, dictionary[locale], homeSeo(settings, locale, dictionary[locale]))])),
    ]),
  ) as SeoDefaults;
  // Formations publiées : nom et résumé de chaque langue, repris par défaut sur Google.
  const formationSeo = formations?.filter((f) => f.status === "published").map((source) => ({
    id: source.id,
    name: source.name,
    path: formationHref(source),
    defaults: Object.fromEntries(LOCALES.map((locale) => {
      const f = localize(source, locale);
      return [locale, { title: dictionary[locale].pages.formation.imageAlt(f.name), description: f.summary || f.headline }];
    })) as SeoDefaults[keyof SeoDefaults],
  })) ?? null;

  return (
    <section>
      <div className="mb-6">
        <p className="eyebrow text-gold">Contenu du site</p>
        <h1 className="mt-2 font-display text-2xl uppercase text-bone">SEO · Référencement Google</h1>
        <p className="mt-2 max-w-2xl text-sm text-mist">
          Ce que Google affiche pour le site : titres et descriptions des pages dans les trois langues, liaison avec Google Search Console,
          image de partage et textes des images. Un champ laissé vide reprend le texte du site.
        </p>
      </div>
      {seo === null ? (
        <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">Impossible de charger les réglages SEO : l&apos;API ne répond pas.</p>
      ) : (
        <SeoEditor
          initial={seo}
          defaults={defaults}
          siteName={brandIdentity(settings).siteName}
          siteUrl={siteUrl()}
          weakImages={images?.filter((m) => isWeakAlt(m.title)).map(({ id, url, title }) => ({ id, url, title })) ?? null}
          imageCount={images?.length ?? 0}
          formations={formationSeo}
        />
      )}
    </section>
  );
}
