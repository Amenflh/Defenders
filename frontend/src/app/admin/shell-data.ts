import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { apiFetch, teamLoginUrl } from "@/lib/session";
import type { SecurityQuote } from "./SecurityQuotesManager";

export type AdminContact = {
  id: string;
  createdAt: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  profile: string;
  trainings: string[];
  availability: string;
  message: string;
  status: string;
  /** « facebook » : formulaire instantané d'une publicité (Lead Ads). */
  source?: string;
  sourceAd?: string | null;
};

/** Lecture admin partagée entre le cadre (compteurs, notifications) et le tableau de bord : un seul appel par requête. */
async function get<T>(path: string): Promise<T | null> {
  const res = await apiFetch(path).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin"));
  return res?.ok ? ((await res.json()) as T) : null;
}

export const getContactRequests = cache(async () => (await get<{ contacts: AdminContact[] }>("/api/admin/contacts"))?.contacts ?? []);
/** null : devis impossibles à charger. */
export const getSecurityQuotes = cache(async () => (await get<{ quotes: SecurityQuote[] }>("/api/admin/security-quotes"))?.quotes ?? null);
export const getAdminUnread = cache(async () => (await get<{ unread: number }>("/api/admin/chat/unread"))?.unread ?? 0);
/** Centre d'appel : contacts à traiter aujourd'hui (0 sans le droit « appels »). */
export const getCallsDue = cache(async () => (await get<{ due: number }>("/api/admin/appels/due"))?.due ?? 0);
/** Pages Facebook dont la connexion a expiré (0 sans droit). */
export const getBrokenPages = cache(async () => (await get<{ broken?: number }>("/api/admin/meta/pages/accounts"))?.broken ?? 0);
export const getAdminSettings = cache(async () => (await get<{ value: Record<string, unknown> }>("/api/admin/settings/site"))?.value ?? {});
