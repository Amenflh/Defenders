"use server";

import { redirect } from "next/navigation";
import type { ChatContact, ChatMessage, ConversationSummary, MetaAccount, SendResult, ThreadResult } from "@/lib/chat";
import { apiFetch, teamLoginUrl } from "@/lib/session";

async function adminFetch(path: string, init?: RequestInit) {
  const res = await apiFetch(path, init).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin"));
  return res;
}

export async function listConversationsAction(): Promise<{ conversations: ConversationSummary[]; unread: number } | null> {
  const res = await adminFetch("/api/admin/chat");
  return res?.ok ? ((await res.json()) as { conversations: ConversationSummary[]; unread: number }) : null;
}

/** Pages Facebook (et comptes Instagram) reliées dans l'admin. */
export async function listMetaAccountsAction(): Promise<MetaAccount[]> {
  const res = await adminFetch("/api/admin/meta/pages/accounts");
  return res?.ok ? ((await res.json()) as { pages: MetaAccount[] }).pages : [];
}

export async function getAdminUnreadAction(): Promise<number> {
  const res = await adminFetch("/api/admin/chat/unread");
  return res?.ok ? ((await res.json()) as { unread: number }).unread : 0;
}

export async function getConversationAction(id: number, after?: number): Promise<ThreadResult & { user?: ChatContact }> {
  const res = await adminFetch(`/api/admin/chat/${id}${after ? `?after=${after}` : ""}`);
  if (!res?.ok) return { ok: false };
  const data = (await res.json()) as { messages: ChatMessage[]; clientReadAt: string | null; user: ChatContact };
  return { ok: true, messages: data.messages, readAt: data.clientReadAt, user: data.user };
}

/** Conversation traitée sans réponse ici (appel, réponse ailleurs) : quitte « admin doit répondre ». */
export async function markHandledAction(id: number): Promise<boolean> {
  const res = await adminFetch(`/api/admin/chat/${id}/traite`, { method: "POST" });
  return !!res?.ok;
}

export async function replyAction(id: number, body: string): Promise<SendResult> {
  const res = await adminFetch(`/api/admin/chat/${id}`, { method: "POST", body: JSON.stringify({ body }) });
  if (res?.ok) return { ok: true, message: ((await res.json()) as { message: ChatMessage }).message };
  if (res?.status === 422) return { ok: false, error: "Message vide ou trop long (2000 caractères max)." };
  // Messenger : fenêtre de 24 h dépassée, page non reliée, refus de Facebook — l'API donne la raison.
  if (res && [409, 502, 503].includes(res.status)) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (data?.error) return { ok: false, error: data.error };
  }
  return { ok: false, error: "Réponse non envoyée. Réessayez." };
}

export type AdStatsData = {
  messengerConversations: number;
  fromAds: number;
  ads: { adId: string; adTitle: string | null; conversations: number; replied: number; firstAt: string; lastAt: string }[];
};

/** Conversations Messenger venues des publicités, par publicité. */
export async function getAdStatsAction(): Promise<AdStatsData | "forbidden" | null> {
  const res = await adminFetch("/api/admin/chat/ads");
  if (res?.status === 403) return "forbidden";
  return res?.ok ? ((await res.json()) as AdStatsData) : null;
}
