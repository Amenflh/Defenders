import type { MetadataRoute } from "next";
import { getSeoSettings, siteUrl } from "@/lib/seo";
import { AI_CRAWLERS } from "@/lib/seo-pages";

/**
 * Pages privées jamais explorées. L'adresse secrète de connexion de l'équipe n'est pas listée : la citer ici
 * la rendrait publique.
 */
const PRIVATE = ["/admin", "/api/", "/mon-espace", "/paiement", "/login", "/register", "/r/"];

// Relu toutes les 5 minutes : les réglages SEO de l'admin et les nouveaux articles y apparaissent sans nouveau build.
export const revalidate = 300;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await getSeoSettings();
  // Site en test (admin › SEO) : rien n'est exploré.
  if (seo.noindex) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      // Assistants IA refusés dans admin › SEO : ni lecture, ni citation du site.
      ...(seo.aiCrawlers === false ? [{ userAgent: [...AI_CRAWLERS], disallow: "/" }] : []),
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
