"use server";

import { redirect } from "next/navigation";
import { apiFetch, teamLoginUrl } from "@/lib/session";

async function adminFetch(path: string, init?: RequestInit) {
  const res = await apiFetch(path, init).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin"));
  return res;
}

export type MetaStatus = { messenger: boolean; whatsapp: boolean; conversionsApi: boolean; capiTestMode: boolean; adsInsights: boolean };

export type AdsCampaign = { id: string; name: string; spend: number; impressions: number; reach: number; clicks: number; leads: number; messages: number; costPerResult: number | null };
export type AdsInsights =
  | { configured: false }
  | {
      configured: true;
      days: number;
      account: string;
      currency: string;
      campaigns: AdsCampaign[];
      total: { spend: number; impressions: number; clicks: number; leads: number; messages: number; costPerResult: number | null };
    };

/** Ce qui est relié à Meta (variables du serveur présentes ou non). */
export async function getMetaStatusAction(): Promise<MetaStatus | "forbidden" | null> {
  const res = await adminFetch("/api/admin/meta/status");
  if (res?.status === 403) return "forbidden";
  return res?.ok ? ((await res.json()) as MetaStatus) : null;
}

/** Dépenses et résultats des campagnes publicitaires (7, 30 ou 90 derniers jours). */
export async function getAdsInsightsAction(days: 7 | 30 | 90): Promise<AdsInsights | "forbidden" | { error: string }> {
  const res = await adminFetch(`/api/admin/meta/insights?days=${days}`);
  if (res?.status === 403) return "forbidden";
  if (res?.ok) return (await res.json()) as AdsInsights;
  const data = (await res?.json().catch(() => null)) as { error?: string } | null;
  return { error: data?.error ?? "Statistiques indisponibles. Réessayez plus tard." };
}

/** Publie la formation sur la page Facebook (texte facultatif ; sinon nom, accroche et lien). */
export async function publishFormationOnFacebookAction(id: number, message: string, pageId?: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const res = await adminFetch(`/api/admin/meta/formations/${id}/publish`, { method: "POST", body: JSON.stringify({ message, ...(pageId ? { pageId } : {}) }) });
  if (res?.ok) return { ok: true, url: ((await res.json()) as { url: string }).url };
  const data = (await res?.json().catch(() => null)) as { error?: string } | null;
  return { ok: false, error: data?.error ?? "Publication impossible. Réessayez plus tard." };
}
