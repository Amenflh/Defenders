import { Prisma, type ChatChannel } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { runInBackground } from "../../lib/background.js";
import { notifyTeamOfMessage } from "../chat/chat.emails.js";

/**
 * Boîte de l'équipe pour les canaux Meta (Messenger, Instagram, WhatsApp) : une conversation par contact
 * et par canal, messages dédoublonnés par leur identifiant chez Meta.
 */

export type MetaChannel = Exclude<ChatChannel, "site">;

export const CHANNEL_LABEL: Record<MetaChannel, string> = { messenger: "Messenger", instagram: "Instagram", whatsapp: "WhatsApp" };

export const MAX_BODY = 4000;

const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

type Ad = { id: string; title: string | null } | null;

/**
 * Conversation du contact, créée au premier événement. `name` n'est demandé (à Meta) qu'à la création.
 * Mémorise la publicité d'origine quand l'événement en indique une.
 */
export async function ensureConversation(channel: MetaChannel, contactId: string, name: () => Promise<string>, ad: Ad = null, accountId: string | null = null): Promise<number> {
  const adData = ad ? { sourceAdId: ad.id, sourceAdTitle: ad.title } : {};
  const where = { channel_messengerPsid: { channel, messengerPsid: contactId } };
  const existing = await prisma.conversation.findUnique({ where, select: { id: true, metaAccountId: true } });
  if (existing) {
    // Page (ou compte Instagram) qui reçoit : mémorisée pour répondre depuis la même.
    const account = accountId && existing.metaAccountId !== accountId ? { metaAccountId: accountId } : {};
    if (ad || Object.keys(account).length) await prisma.conversation.update({ where: { id: existing.id }, data: { ...adData, ...account } });
    return existing.id;
  }
  const contactName = await name();
  try {
    const created = await prisma.conversation.create({ data: { channel, messengerPsid: contactId, contactName, metaAccountId: accountId, ...adData }, select: { id: true } });
    return created.id;
  } catch (err) {
    // Deux événements simultanés du même contact : l'autre a créé la conversation.
    if (!isUniqueViolation(err)) throw err;
    return (await prisma.conversation.findUniqueOrThrow({ where, select: { id: true } })).id;
  }
}

/**
 * Enregistre un message reçu du contact, ou envoyé par l'entreprise hors du site (écho : Meta Business Suite,
 * application WhatsApp Business…). Prévient l'équipe par e-mail au premier message non lu d'une série.
 */
export async function recordMessage(input: { channel: MetaChannel; conversationId: number; body: string; externalId: string | null; at: Date; echo: boolean }): Promise<boolean> {
  const { channel, conversationId, body, externalId, at, echo } = input;
  try {
    const result = await prisma.$transaction(async (tx) => {
      // Webhook renvoyé par Meta, ou écho d'une réponse déjà enregistrée par le site.
      if (externalId && (await tx.chatMessage.findUnique({ where: { externalId }, select: { id: true } }))) return null;
      const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId }, select: { adminReadAt: true, contactName: true, autoReplyAt: true } });
      // Écho de notre réponse automatique arrivé avant son enregistrement : ce n'est pas une lecture par l'équipe.
      const automatic = echo && !!conversation.autoReplyAt && Math.abs(at.getTime() - conversation.autoReplyAt.getTime()) < 120_000;
      const pendingBefore = echo
        ? 1
        : await tx.chatMessage.count({
            where: { conversationId, sender: "client", ...(conversation.adminReadAt ? { createdAt: { gt: conversation.adminReadAt } } : {}) },
          });
      await tx.chatMessage.create({ data: { conversationId, sender: echo ? "admin" : "client", body, externalId, createdAt: at, automatic } });
      await tx.conversation.update({
        where: { id: conversationId },
        // Une réponse envoyée hors du site vaut lecture par l'équipe.
        data: automatic ? { lastMessageAt: at } : echo ? { lastMessageAt: at, adminReadAt: at, needsReply: false } : { lastMessageAt: at, lastInboundAt: at },
      });
      return { notifyTeam: !echo && pendingBefore === 0, name: conversation.contactName };
    });
    if (!result) return false;
    if (result.notifyTeam) {
      runInBackground(
        notifyTeamOfMessage({ name: result.name || `Contact ${CHANNEL_LABEL[channel]}` }, body, channel).catch((err) =>
          console.error(`[${channel}] e-mail équipe non envoyé`, err),
        ),
      );
    }
    return true;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err; // doublon arrivé en même temps : déjà enregistré
    return false;
  }
}
