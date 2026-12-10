import "server-only";
import { redirect } from "next/navigation";
import type { Academy } from "@/lib/academies";
import { apiFetch } from "@/lib/session";

export type PostTranslation = { title: string; excerpt: string; content: string; coverAlt: string; seoTitle: string; seoDescription: string };

/** Article tel que l'éditeur le lit et l'envoie à /api/admin/blog. */
export type AdminPost = {
  slug: string;
  status: "draft" | "published";
  title: string;
  excerpt: string;
  content: string;
  coverUrl: string;
  coverAlt: string;
  category: string;
  tags: string[];
  authorName: string;
  seoTitle: string;
  seoDescription: string;
  translations: Partial<Record<"en" | "ar", PostTranslation>>;
  academy: Academy | null;
  formationId: number | null;
  featured: boolean;
  publishedAt: string | null;
};

export type AdminPostRow = {
  id: number;
  slug: string;
  title: string;
  status: "draft" | "published";
  category: string;
  coverUrl: string;
  featured: boolean;
  views: number;
  publishedAt: string | null;
  updatedAt: string;
  translations: Partial<Record<"en" | "ar", Partial<PostTranslation>>>;
  seoDescription: string;
  excerpt: string;
};

async function adminGet<T>(path: string, next: string): Promise<T | null | "not-found"> {
  const res = await apiFetch(path).catch(() => null);
  if (!res) return null;
  if (res.status === 401) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (res.status === 404) return "not-found";
  return res.ok ? ((await res.json()) as T) : null;
}

export async function listAdminPosts() {
  const data = await adminGet<{ posts: AdminPostRow[] }>("/api/admin/blog", "/admin/blog");
  return data && data !== "not-found" ? data.posts : null;
}

export async function getAdminPost(id: number) {
  const data = await adminGet<{ post: AdminPost & { id: number; views: number; updatedAt: string } }>(`/api/admin/blog/${id}`, `/admin/blog/${id}`);
  return data === "not-found" ? "not-found" : (data?.post ?? null);
}

export const EMPTY_POST: AdminPost = {
  slug: "", status: "draft", title: "", excerpt: "", content: "", coverUrl: "", coverAlt: "", category: "", tags: [], authorName: "",
  seoTitle: "", seoDescription: "", translations: {}, academy: null, formationId: null, featured: false, publishedAt: null,
};
