import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { getDictionary } from "./i18n/server";
import type { Locale } from "./i18n/config";
import type { Dictionary } from "./i18n/dictionaries";
import { SEO_PAGES, seoFallback, shareImageUrl, type SeoPageKey, type SeoSettings } from "./seo-pages";
import { apiFetch } from "./session";
import { ROUND_LOGO, brandIdentity, getSiteSettings, settingText, type SiteSettings } from "./settings";

/** Réglages SEO (admin › SEO), lus une seule fois par requête. */
export const getSeoSettings = cache(async (): Promise<SeoSettings> => {
  const res = await apiFetch("/api/content/settings/seo").catch(() => null);
  if (!res?.ok) return {};
  return ((await res.json()) as { value: SeoSettings }).value ?? {};
});

/** Langue des aperçus de partage (Open Graph). */
export const OG_LOCALE: Record<Locale, string> = { fr: "fr_FR", en: "en_GB", ar: "ar_TN" };

/** Adresse publique du site (domaine final en production). */
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3001").replace(/\/+$/, "");

/** Titre et description par défaut de l'accueil : nom du site et accroche (réglée dans Paramètres en français). */
export function homeSeo(settings: SiteSettings, locale: Locale, t: Dictionary) {
  return {
    title: `${brandIdentity(settings).siteName} — Formations certifiantes`,
    description: (locale === "fr" && settingText(settings, "heroDescription")) || t.home.heroDescription,
  };
}

/** Titre et description d'une page : ceux saisis dans admin › SEO, sinon les textes par défaut. */
export async function pageMetadata(key: SeoPageKey): Promise<Metadata> {
  const [seo, settings, { locale, t }] = await Promise.all([getSeoSettings(), getSiteSettings(), getDictionary()]);
  const { siteName, logoUrl = ROUND_LOGO } = brandIdentity(settings);
  const fallback = seoFallback(key, t, homeSeo(settings, locale, t));
  const saved = seo.pages?.[key]?.[locale] ?? {};
  const title = saved.title?.trim() || fallback.title;
  const description = saved.description?.trim() || fallback.description;
  const path = SEO_PAGES.find((page) => page.key === key)?.path || "/";
  return {
    // Accueil : titre complet, sans le nom du site ajouté à la fin.
    title: key === "home" ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    // Remplace celui du layout en entier (Next ne fusionne pas) : nom du site et image repris ici.
    openGraph: { type: "website", siteName, locale: OG_LOCALE[locale], title, description, url: path, images: [shareImageUrl(seo.shareImage) || logoUrl] },
  };
}

/** Bloc de données structurées (schema.org) : `<` échappé pour qu'un texte saisi ne ferme jamais la balise. */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
}
