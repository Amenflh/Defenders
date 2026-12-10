/** Types partagés de la discussion client ↔ équipe (réponses de /api/me/chat et /api/admin/chat). */

export type ChatSender = "client" | "admin";
/** `automatic` : réponse automatique du site (demande du numéro, remerciement). */
export type ChatMessage = { id: number; sender: ChatSender; body: string; createdAt: string; automatic?: boolean };

/** Résultat d'un chargement de fil : `readAt` = dernière lecture par l'autre côté (pour l'indicateur « Lu »). */
export type ThreadResult = { ok: true; messages: ChatMessage[]; readAt: string | null } | { ok: false };
export type SendResult = { ok: true; message: ChatMessage } | { ok: false; error: string };

/** Interlocuteur : compte client du site (id) ou contact Meta (id null ; WhatsApp : son numéro). */
export type ChatContact = { id: number | null; name: string; email: string; phone: string };
export type ChatChannel = "site" | "messenger" | "instagram" | "whatsapp";
/** Conversation d'un canal Meta (Messenger, Instagram, WhatsApp) : publicité d'origine et date limite de réponse (24 h après le dernier message du contact). */
export type MessengerInfo = { sourceAdId: string | null; sourceAdTitle: string | null; replyUntil: string | null; accountId?: string | null };
/** Page Facebook reliée (et son compte Instagram) : filtre et nom affiché dans la boîte. */
export type MetaAccount = { pageId: string; name: string; instagramId: string | null; instagramUsername: string };
/** Nom de la page ou du compte Instagram qui a reçu la conversation. */
export const accountLabel = (accounts: MetaAccount[], id: string | null | undefined): string | null => {
  if (!id) return null;
  const page = accounts.find((a) => a.pageId === id || a.instagramId === id);
  if (!page) return null;
  return page.instagramId === id ? `@${page.instagramUsername}` : page.name;
};
export type ConversationSummary = {
  id: number;
  lastMessageAt: string;
  channel: ChatChannel;
  user: ChatContact;
  messenger: MessengerInfo | null;
  lastMessage: ChatMessage | null;
  unread: number;
  /** « Admin doit répondre » : le contact a écrit sans laisser de numéro après la réponse automatique. */
  needsReply?: boolean;
};

export const MAX_CHAT_MESSAGE = 2000;
