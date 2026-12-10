import type { MetadataRoute } from "next";
import { getSeoSettings, siteUrl } from "@/lib/seo";

/**
 * Pages privées jamais explorées. L'adresse secrète de connexion de l'équipe n'est pas listée : la citer ici
 * la rendrait publique.
 */
const PRIVATE = ["/admin", "/api/", "/mon-espace", "/paiement", "/login", "/register", "/r/"];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await getSeoSettings();
  return {
    // Site en test (admin › SEO) : rien n'est exploré.
    rules: seo.noindex ? { userAgent: "*", disallow: "/" } : { userAgent: "*", allow: "/", disallow: PRIVATE },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
