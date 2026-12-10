import "server-only";
import { cache } from "react";
import type { Academy } from "./academies";
import type { Locale } from "./i18n/config";
import { apiFetch } from "./session";

/** Champs traduits d'un article (anglais, arabe) ; un champ vide reprend le français. */
export type BlogTranslation = Partial<Record<"title" | "excerpt" | "content" | "coverAlt" | "seoTitle" | "seoDescription", string>>;

export type BlogCard = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  coverUrl: string;
  coverAlt: string;
  category: string;
  tags: string[];
  authorName: string;
  academy: Academy | null;
  featured: boolean;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  translations: Partial<Record<"en" | "ar", BlogTranslation>>;
};

export type BlogPost = BlogCard & {
  content: string;
  seoTitle: string;
  seoDescription: string;
  formation: { id: number; slug: string; name: string; headline: string; summary: string; coverUrl: string | null; academy: Academy; translations?: Record<string, Record<string, unknown>> } | null;
};

export type BlogList = { posts: BlogCard[]; total: number; page: number; pages: number; categories: { name: string; count: number }[]; featured: BlogCard | null };

export const BLOG_PAGE_SIZE = 9;

/** Article dans la langue du visiteur : chaque champ traduit et rempli remplace le français. */
export function localizePost<T extends BlogCard>(post: T, locale: Locale): T {
  if (locale === "fr") return post;
  const translation = post.translations?.[locale] ?? {};
  const merged: Record<string, unknown> = { ...post };
  for (const [key, value] of Object.entries(translation)) if (typeof value === "string" && value.trim() && key in post) merged[key] = value;
  return merged as T;
}

/** Articles publiés (liste, filtres, pagination) ; null si l'API ne répond pas. */
export async function getBlogList(params: { page?: number; category?: string; tag?: string; q?: string }): Promise<BlogList | null> {
  const query = new URLSearchParams({ limit: String(BLOG_PAGE_SIZE), page: String(params.page ?? 1) });
  if (params.category) query.set("category", params.category);
  if (params.tag) query.set("tag", params.tag);
  if (params.q) query.set("q", params.q);
  const res = await apiFetch(`/api/blog?${query}`).catch(() => null);
  return res?.ok ? ((await res.json()) as BlogList) : null;
}

/** Un article et ses articles proches ; null : introuvable, "unavailable" : API injoignable. */
export const getBlogPost = cache(async (slug: string): Promise<{ post: BlogPost; related: BlogCard[] } | null | "unavailable"> => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const res = await apiFetch(`/api/blog/${slug}`).catch(() => null);
  if (!res) return "unavailable";
  if (res.status === 404) return null;
  if (!res.ok) return "unavailable";
  return (await res.json()) as { post: BlogPost; related: BlogCard[] };
});

/** Tous les articles publiés (sitemap, flux RSS, llms.txt). */
export const getBlogIndex = cache(async (): Promise<BlogCard[]> => {
  const res = await apiFetch("/api/blog/index").catch(() => null);
  return res?.ok ? ((await res.json()) as { posts: BlogCard[] }).posts : [];
});

/** Adresse publique d'un article. */
export const blogHref = (post: { slug: string }) => `/blog/${post.slug}`;
