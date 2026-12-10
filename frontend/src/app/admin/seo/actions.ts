"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch, teamLoginUrl } from "@/lib/session";
import type { SeoSettings } from "@/lib/seo-pages";

type Result = { ok: boolean; message?: string };

async function call(path: string, init: RequestInit): Promise<Result> {
  const res = await apiFetch(path, init).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin/seo"));
  if (!res) return { ok: false, message: "L'API ne répond pas. Réessayez dans un instant." };
  if (res.status === 403) return { ok: false, message: "Votre compte n'a pas le droit de modifier le SEO." };
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string[]> };
    return { ok: false, message: Object.values(data.errors ?? {})[0]?.[0] ?? data.error ?? "Enregistrement impossible." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Réglages SEO du site (Google, image de partage, titres et descriptions des pages). */
export async function saveSeoAction(value: SeoSettings): Promise<Result> {
  return call("/api/admin/settings/seo", { method: "PUT", body: JSON.stringify(value) });
}

/** Texte alternatif d'une image (son titre dans la médiathèque, lu par Google et les lecteurs d'écran). */
export async function saveImageAltAction(id: number, title: string): Promise<Result> {
  return call(`/api/admin/media/${id}`, { method: "PATCH", body: JSON.stringify({ title }) });
}
