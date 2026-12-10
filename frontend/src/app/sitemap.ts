import type { MetadataRoute } from "next";
import { formationHref } from "@/lib/academies";
import { blogHref, getBlogIndex } from "@/lib/blog";
import { getFormations } from "@/lib/formations";
import { siteUrl } from "@/lib/seo";

// Relu toutes les 5 minutes : les réglages SEO de l'admin et les nouveaux articles y apparaissent sans nouveau build.
export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteUrl();
  const [formations, posts] = await Promise.all([getFormations().then((list) => list ?? []), getBlogIndex()]);
  const routes = [
    "",
    "/fitness-academy",
    "/formations",
    "/trouver-ma-formation",
    ...formations.map(formationHref),
    "/planning",
    "/historique",
    "/blog",
    "/tunisian-security-academy",
    "/contact",
    "/mentions-legales",
    "/politique-de-confidentialite",
    "/cookies",
    "/reglement-interieur",
  ];

  return [
    ...routes.map((route) => ({
      url: `${baseUrl}${route}`,
      lastModified: new Date(),
      changeFrequency: route === "" || route === "/blog" ? ("weekly" as const) : ("monthly" as const),
      priority: route === "" ? 1 : route === "/contact" ? 0.9 : 0.7,
    })),
    // Articles : date de dernière modification réelle, image de couverture.
    ...posts.map((post) => ({
      url: `${baseUrl}${blogHref(post)}`,
      lastModified: new Date(post.updatedAt),
      changeFrequency: "monthly" as const,
      priority: 0.6,
      ...(post.coverUrl ? { images: [new URL(post.coverUrl, baseUrl).href] } : {}),
    })),
  ];
}
