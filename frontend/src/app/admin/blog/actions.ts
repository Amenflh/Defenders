"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch, teamLoginUrl } from "@/lib/session";
import type { AdminPost } from "./data";

export type SaveResult = { ok: boolean; id?: number; message?: string; errors?: Record<string, string[] | undefined> };

function refresh() {
  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  revalidatePath("/", "layout");
}

/** Crée (id null) ou met à jour un article. */
export async function savePostAction(id: number | null, post: AdminPost): Promise<SaveResult> {
  const res = await apiFetch(id ? `/api/admin/blog/${id}` : "/api/admin/blog", { method: id ? "PATCH" : "POST", body: JSON.stringify(post) }).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl(id ? `/admin/blog/${id}` : "/admin/blog/nouveau"));
  if (!res) return { ok: false, message: "L'API ne répond pas. Réessayez dans un instant." };
  const data = (await res.json().catch(() => ({}))) as { post?: { id: number }; error?: string; errors?: SaveResult["errors"] };
  if (res.status === 403) return { ok: false, message: "Votre compte n'a pas le droit de modifier le blog." };
  if (!res.ok) {
    const first = Object.values(data.errors ?? {})[0]?.[0];
    return { ok: false, message: first ?? data.error ?? "Enregistrement impossible.", errors: data.errors };
  }
  refresh();
  return { ok: true, id: data.post?.id };
}

/** Publier / repasser en brouillon depuis la liste. */
export async function setPostStatusAction(id: number, status: "draft" | "published"): Promise<SaveResult> {
  const res = await apiFetch(`/api/admin/blog/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin/blog"));
  if (!res?.ok) return { ok: false, message: "Action impossible. Réessayez." };
  refresh();
  return { ok: true };
}

export async function deletePostAction(id: number): Promise<SaveResult> {
  const res = await apiFetch(`/api/admin/blog/${id}`, { method: "DELETE" }).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin/blog"));
  if (!res?.ok) return { ok: false, message: "Suppression impossible." };
  refresh();
  return { ok: true };
}
