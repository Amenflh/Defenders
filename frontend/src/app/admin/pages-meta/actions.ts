"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch, teamLoginUrl } from "@/lib/session";

type Result = { ok: boolean; message?: string; found?: number };

async function call(path: string, init: RequestInit): Promise<Result> {
  const res = await apiFetch(path, init).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin/pages-meta"));
  if (!res) return { ok: false, message: "L'API ne répond pas. Réessayez dans un instant." };
  const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string[]>; found?: number };
  if (res.status === 403) return { ok: false, message: "Votre compte n'a pas le droit de modifier les pages." };
  if (!res.ok) return { ok: false, message: Object.values(data.errors ?? {})[0]?.[0] ?? data.error ?? "Action impossible." };
  revalidatePath("/admin/pages-meta");
  return { ok: true, found: data.found };
}

export async function addTokenAction(token: string) {
  return call("/api/admin/meta/pages/token", { method: "POST", body: JSON.stringify({ token }) });
}
export async function togglePageAction(id: number, enabled: boolean) {
  return call(`/api/admin/meta/pages/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
}
export async function removePageAction(id: number) {
  return call(`/api/admin/meta/pages/${id}`, { method: "DELETE" });
}
