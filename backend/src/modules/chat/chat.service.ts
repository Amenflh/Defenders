import { Prisma, type ChatChannel, type ChatSender } from "../../generated/prisma/client.js";
import { HttpError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { messengerEnabled, REPLY_WINDOW_MS, sendText } from "../messenger/messenger.graph.js";
import { sendWhatsappText, whatsappEnabled } from "../whatsapp/whatsapp.graph.js";
import { CHANNEL_LABEL } from "../meta/inbox.js";

/** Nombre maximum de messages renvoyés par requête (historique le plus récent). */
const PAGE = 200;

export type MessageDto = { id: number; sender: ChatSender; body: string; createdAt: Date };

const messageSelect = { id: true, sender: true, body: true, createdAt: true, automatic: true } as const;

/**
 * Messages d'une conversation : les `PAGE` derniers, ou seulement ceux d'id > after
 * (le frontend rafraîchit toutes les quelques secondes en ne demandant que la suite).
 */
async function messagesOf(conversationId: number, after?: number): Promise<MessageDto[]> {
  if (after !== undefined) {
    return prisma.chatMessage.findMany({ where: { conversationId, id: { gt: after } }, orderBy: { id: "asc" }, take: PAGE, select: messageSelect });
  }
  const latest = await prisma.chatMessage.findMany({ where: { conversationId }, orderBy: { id: "desc" }, take: PAGE, select: messageSelect });
  return latest.reverse();
}

const countUnread = (conversationId: number, from: ChatSender, since: Date | null) =>
  prisma.chatMessage.count({ where: { conversationId, sender: from, ...(since ? { createdAt: { gt: since } } : {}) } });

// ---------------------------------------------------------------- Côté client

/** Conversation du client (null s'il n'a encore rien écrit). La lecture marque les réponses comme lues. */
export async function getClientThread(userId: number, after?: number) {
  const conversation = await prisma.conversation.findUnique({ where: { userId } });
  if (!conversation) return { conversationId: null, messages: [], adminReadAt: null };
  const messages = await messagesOf(conversation.id, after);
  await prisma.conversation.update({ where: { id: conversation.id }, data: { clientReadAt: new Date() } });
  return { conversationId: conversation.id, messages, adminReadAt: conversation.adminReadAt };
}

export async function clientUnreadCount(userId: number): Promise<number> {
  const conversation = await prisma.conversation.findUnique({ where: { userId }, select: { id: true, clientReadAt: true } });
  return conversation ? countUnread(conversation.id, "admin", conversation.clientReadAt) : 0;
}

/**
 * Message du client ; crée la conversation au premier message.
 * `notifyTeam` est vrai quand l'équipe n'avait aucun message non lu : c'est le moment de la prévenir par e-mail
 * (un seul e-mail par série de messages, pas un par message).
 */
export async function postClientMessage(userId: number, body: string) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const conversation = await tx.conversation.upsert({
      where: { userId },
      create: { userId, lastMessageAt: now, clientReadAt: now },
      update: { lastMessageAt: now, clientReadAt: now },
    });
    const pendingBefore = await tx.chatMessage.count({
      where: { conversationId: conversation.id, sender: "client", ...(conversation.adminReadAt ? { createdAt: { gt: conversation.adminReadAt } } : {}) },
    });
    const message = await tx.chatMessage.create({ data: { conversationId: conversation.id, sender: "client", body }, select: messageSelect });
    return { message, conversationId: conversation.id, notifyTeam: pendingBefore === 0 };
  });
}

// ---------------------------------------------------------------- Côté équipe (admin)

/** Champs d'une conversation nécessaires pour décrire l'interlocuteur (compte du site ou contact Messenger). */
const contactSelect = {
  channel: true,
  messengerPsid: true,
  contactName: true,
  sourceAdId: true,
  sourceAdTitle: true,
  lastInboundAt: true,
  metaAccountId: true,
  user: { select: { id: true, name: true, email: true, phone: true } },
} as const;

type ContactRow = {
  channel: ChatChannel;
  messengerPsid: string | null;
  contactName: string;
  sourceAdId: string | null;
  sourceAdTitle: string | null;
  lastInboundAt: Date | null;
  metaAccountId: string | null;
  user: { id: number; name: string; email: string; phone: string } | null;
};

/**
 * Interlocuteur au même format pour tous les canaux. Canaux Meta : origine publicitaire éventuelle
 * et date limite de réponse (24 h après le dernier message du contact, règle de Meta).
 * Le champ s'appelle encore `messenger` (format attendu par le frontend).
 */
function describeContact({ messengerPsid: contactId, ...row }: ContactRow) {
  const fallbackName = row.channel === "site" ? "Client" : `Contact ${CHANNEL_LABEL[row.channel]}`;
  const phone = row.channel === "whatsapp" && contactId ? `+${contactId}` : "";
  const user = row.user ?? { id: null, name: row.contactName || fallbackName, email: "", phone };
  // Canaux Meta (Messenger, Instagram, WhatsApp) : publicité d'origine et date limite de réponse.
  const messenger =
    row.channel !== "site"
      ? {
          sourceAdId: row.sourceAdId,
          sourceAdTitle: row.sourceAdTitle,
          /** Page Facebook ou compte Instagram qui a reçu la conversation. */
          accountId: row.metaAccountId,
          replyUntil: row.lastInboundAt ? new Date(row.lastInboundAt.getTime() + REPLY_WINDOW_MS) : null,
        }
      : null;
  return { channel: row.channel, user, messenger };
}

/** Boîte de réception : conversations les plus récentes d'abord, avec aperçu et nombre de messages non lus. */
export async function listConversations() {
  const conversations = await prisma.conversation.findMany({
    // « Admin doit répondre » en tête, puis les plus récentes.
    orderBy: [{ needsReply: "desc" }, { lastMessageAt: "desc" }],
    take: 200,
    select: {
      id: true,
      lastMessageAt: true,
      adminReadAt: true,
      needsReply: true,
      ...contactSelect,
      messages: { orderBy: { id: "desc" }, take: 1, select: messageSelect },
    },
  });
  const unread = await Promise.all(conversations.map((c) => countUnread(c.id, "client", c.adminReadAt)));
  return conversations.map((c, i) => ({
    id: c.id,
    lastMessageAt: c.lastMessageAt,
    needsReply: c.needsReply,
    ...describeContact(c),
    lastMessage: c.messages[0] ?? null,
    unread: unread[i],
  }));
}

/**
 * Conversations Messenger venues des publicités « Envoyer un message », par publicité :
 * nombre de conversations, combien ont reçu une réponse de l'équipe, première et dernière.
 */
export async function adStats(accountId?: string) {
  const account = accountId ? Prisma.sql`AND c.meta_account_id = ${accountId}` : Prisma.empty;
  const [ads, totals] = await Promise.all([
    prisma.$queryRaw<{ adId: string; adTitle: string | null; conversations: bigint; replied: bigint; firstAt: Date; lastAt: Date }[]>`
      SELECT c.source_ad_id AS "adId",
             MAX(c.source_ad_title) AS "adTitle",
             COUNT(*)::bigint AS conversations,
             COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM chat_messages m WHERE m.conversation_id = c.id AND m.sender = 'admin'))::bigint AS replied,
             MIN(c.created_at) AS "firstAt",
             MAX(c.last_message_at) AS "lastAt"
      FROM conversations c
      WHERE c.channel <> 'site' AND c.source_ad_id IS NOT NULL ${account}
      GROUP BY c.source_ad_id
      ORDER BY conversations DESC, "lastAt" DESC
      LIMIT 100`,
    prisma.$queryRaw<{ messenger: bigint; fromAds: bigint }[]>`
      SELECT COUNT(*)::bigint AS messenger, COUNT(c.source_ad_id)::bigint AS "fromAds"
      FROM conversations c WHERE c.channel <> 'site' ${account}`,
  ]);
  return {
    messengerConversations: Number(totals[0]?.messenger ?? 0),
    fromAds: Number(totals[0]?.fromAds ?? 0),
    ads: ads.map((row) => ({ ...row, conversations: Number(row.conversations), replied: Number(row.replied) })),
  };
}

export async function adminUnreadTotal(): Promise<number> {
  const rows = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT COUNT(*)::bigint AS total
    FROM chat_messages m
    JOIN conversations c ON c.id = m.conversation_id
    WHERE m.sender = 'client' AND (c.admin_read_at IS NULL OR m.created_at > c.admin_read_at)`;
  return Number(rows[0]?.total ?? 0);
}

/** Fil d'une conversation pour l'équipe ; la lecture marque les messages du client comme lus. */
export async function getAdminThread(conversationId: number, after?: number) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, clientReadAt: true, needsReply: true, callLeads: { take: 1, select: { id: true, phone: true, status: true } }, ...contactSelect },
  });
  if (!conversation) throw new NotFoundError("Conversation introuvable");
  const messages = await messagesOf(conversationId, after);
  await prisma.conversation.update({ where: { id: conversationId }, data: { adminReadAt: new Date() } });
  return {
    conversationId,
    ...describeContact(conversation),
    messages,
    clientReadAt: conversation.clientReadAt,
    needsReply: conversation.needsReply,
    callLead: conversation.callLeads[0] ?? null,
  };
}

/**
 * Réponse de l'équipe. Conversation Messenger : le message part d'abord sur Facebook, puis il est
 * enregistré avec son identifiant Facebook (l'écho renvoyé par le webhook est alors ignoré).
 */
export async function postAdminMessage(conversationId: number, authorId: number, body: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, channel: true, messengerPsid: true, lastInboundAt: true, metaAccountId: true },
  });
  if (!conversation) throw new NotFoundError("Conversation introuvable");

  let externalId: string | null = null;
  if (conversation.channel !== "site") {
    const channel = conversation.channel;
    const connected = channel === "whatsapp" ? whatsappEnabled() : await messengerEnabled();
    const elsewhere = channel === "whatsapp" ? "l'application WhatsApp Business" : "Meta Business Suite";
    if (!connected || !conversation.messengerPsid) {
      throw new HttpError(503, `${CHANNEL_LABEL[channel]} n'est pas relié au site : répondez depuis ${elsewhere}.`);
    }
    if (!conversation.lastInboundAt || Date.now() - conversation.lastInboundAt.getTime() > REPLY_WINDOW_MS) {
      throw new HttpError(409, `Plus de 24 h depuis le dernier message de ce contact : ${CHANNEL_LABEL[channel]} n'autorise plus de réponse depuis le site. Répondez depuis ${elsewhere}.`);
    }
    externalId = channel === "whatsapp" ? await sendWhatsappText(conversation.messengerPsid, body) : await sendText(conversation.messengerPsid, body, channel, conversation.metaAccountId);
  }

  const save = () =>
    prisma.$transaction(async (tx) => {
      const now = new Date();
      // Répondre implique d'avoir lu : les messages du client passent en « lus ».
      await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now, adminReadAt: now, needsReply: false } });
      if (!externalId) return tx.chatMessage.create({ data: { conversationId, sender: "admin", authorId, body }, select: messageSelect });
      // L'écho du webhook a pu arriver avant : on complète alors le message déjà enregistré.
      return tx.chatMessage.upsert({
        where: { externalId },
        create: { conversationId, sender: "admin", authorId, body, externalId },
        update: { authorId },
        select: messageSelect,
      });
    });
  try {
    return await save();
  } catch (err) {
    // Écho enregistré exactement en même temps : un second passage tombe sur la branche « update ».
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && externalId) return save();
    throw err;
  }
}
