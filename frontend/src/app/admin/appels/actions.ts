"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch, teamLoginUrl } from "@/lib/session";
import type { CallCenterSettings, CallEvent, CallStatus } from "./types";

type Result = { ok: boolean; message?: string };

async function call(path: string, init?: RequestInit) {
  const res = await apiFetch(path, init).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin/appels"));
  return res;
}

async function errorOf(res: Response | null): Promise<string> {
  if (!res) return "L'API ne répond pas. Réessayez dans un instant.";
  if (res.status === 403) return "Votre compte n'a pas accès au centre d'appel.";
  const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string[]> };
  return Object.values(data.errors ?? {})[0]?.[0] ?? data.error ?? "Action impossible. Réessayez.";
}

export type LeadUpdate = Partial<{ status: CallStatus; callbackAt: string | null; note: string; name: string; interest: string; assigneeId: number | null; called: true }>;

export async function updateLeadAction(id: number, changes: LeadUpdate): Promise<Result> {
  const res = await call(`/api/admin/appels/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
  if (!res?.ok) return { ok: false, message: await errorOf(res) };
  revalidatePath("/admin/appels");
  return { ok: true };
}

export async function addLeadAction(input: { phone: string; name: string; interest: string; note: string }): Promise<Result> {
  const res = await call("/api/admin/appels", { method: "POST", body: JSON.stringify(input) });
  if (!res?.ok) return { ok: false, message: await errorOf(res) };
  revalidatePath("/admin/appels");
  return { ok: true };
}

export async function deleteLeadAction(id: number): Promise<Result> {
  const res = await call(`/api/admin/appels/${id}`, { method: "DELETE" });
  if (!res?.ok) return { ok: false, message: await errorOf(res) };
  revalidatePath("/admin/appels");
  return { ok: true };
}

export async function leadHistoryAction(id: number): Promise<CallEvent[] | null> {
  const res = await call(`/api/admin/appels/${id}`);
  return res?.ok ? ((await res.json()) as { lead: { events: CallEvent[] } }).lead.events : null;
}

export async function saveCallSettingsAction(settings: CallCenterSettings): Promise<Result> {
  const res = await call("/api/admin/appels/settings", { method: "PUT", body: JSON.stringify(settings) });
  if (!res?.ok) return { ok: false, message: await errorOf(res) };
  return { ok: true };
}
