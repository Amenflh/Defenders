import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../../config.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { notifyTeamOfMessage } from "../chat/chat.emails.js";
import { fetchContactName } from "./messenger.graph.js";
import { runInBackground } from "../../lib/background.js";

/**
 * Réception des messages de la page Facebook (webhook Messenger) dans la messagerie de l'équipe.
 * Événements traités : messages et clics de boutons du contact, échos des messages envoyés par la page
 * (depuis le site ou depuis Meta Business Suite), origine publicitaire (referral).
 */

type Referral = { source?: string; type?: string; ad_id?: string; ads_context_data?: { ad_title?: string } };
type Attachment = { type?: string; payload?: { url?: string; title?: string } | null };
type MessagingEvent = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; attachments?: Attachment[]; referral?: Referral };
  postback?: { title?: string; payload?: string; referral?: Referral };
  referral?: Referral;
};
export type WebhookPayload = { object?: string; entry?: { id?: string; messaging?: MessagingEvent[] }[] };

const MAX_BODY = 4000;

const ATTACHMENT_LABELS: Record<string, string> = {
  image: "Image",
  video: "Vidéo",
  audio: "Message vocal",
  file: "Fichier",
  sticker: "Autocollant",
  location: "Position",
  fallback: "Lien",
  template: "Message enrichi",
};

/** Signature X-Hub-Signature-256 : HMAC-SHA256 du corps brut avec la clé secrète de l'application. */
export function isValidSignature(rawBody: Buffer, header: string | undefined): boolean {
  if (!config.messenger.appSecret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", config.messenger.appSecret).update(rawBody).digest();
  const received = Buffer.from(header.slice("sha256=".length), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** Texte enregistré pour un message : son texte, puis une ligne par pièce jointe (type et lien). */
function describeMessage(message: NonNullable<MessagingEvent["message"]>): string {
  const parts = message.text?.trim() ? [message.text.trim()] : [];
  for (const attachment of message.attachments ?? []) {
    const label = ATTACHMENT_LABELS[attachment.type ?? ""] ?? "Pièce jointe";
    const url = attachment.payload?.url;
    parts.push(`📎 ${label}${url ? ` : ${url}` : ""}`);
  }
  return parts.join("\n").slice(0, MAX_BODY);
}

const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

/** Conversation du contact, créée au premier événement (avec son nom Facebook). Mémorise la publicité d'origine. */
async function ensureConversation(psid: string, referral: Referral | undefined) {
  const ad = referral?.ad_id ? { sourceAdId: referral.ad_id, sourceAdTitle: referral.ads_context_data?.ad_title ?? null } : {};
  const existing = await prisma.conversation.findUnique({ where: { messengerPsid: psid }, select: { id: true } });
  if (existing) {
    if (ad.sourceAdId) await prisma.conversation.update({ where: { id: existing.id }, data: ad });
    return existing.id;
  }
  const contactName = await fetchContactName(psid);
  try {
    const created = await prisma.conversation.create({ data: { channel: "messenger", messengerPsid: psid, contactName, ...ad }, select: { id: true } });
    return created.id;
  } catch (err) {
    // Deux événements simultanés du même contact : l'autre a créé la conversation.
    if (!isUniqueViolation(err)) throw err;
    const again = await prisma.conversation.findUniqueOrThrow({ where: { messengerPsid: psid }, select: { id: true } });
    return again.id;
  }
}

async function handleEvent(event: MessagingEvent): Promise<void> {
  const echo = event.message?.is_echo === true;
  // Écho : message envoyé PAR la page, le contact est le destinataire.
  const psid = echo ? event.recipient?.id : event.sender?.id;
  if (!psid) return;

  const referral = event.referral ?? event.postback?.referral ?? event.message?.referral;
  const body = event.message ? describeMessage(event.message) : (event.postback?.title || event.postback?.payload || "").slice(0, MAX_BODY);
  // Accusés de lecture / de remise, réactions… : rien à afficher.
  if (!body && !referral?.ad_id) return;

  const conversationId = await ensureConversation(psid, referral);
  if (!body) return;

  const at = event.timestamp ? new Date(event.timestamp) : new Date();
  const externalId = event.message?.mid ?? null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Webhook renvoyé par Facebook, ou écho d'une réponse déjà enregistrée par le site.
      if (externalId && (await tx.chatMessage.findUnique({ where: { externalId }, select: { id: true } }))) return null;
      const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId }, select: { adminReadAt: true, contactName: true } });
      const pendingBefore = echo
        ? 1
        : await tx.chatMessage.count({
            where: { conversationId, sender: "client", ...(conversation.adminReadAt ? { createdAt: { gt: conversation.adminReadAt } } : {}) },
          });
      await tx.chatMessage.create({ data: { conversationId, sender: echo ? "admin" : "client", body, externalId, createdAt: at } });
      await tx.conversation.update({
        where: { id: conversationId },
        // Une réponse envoyée depuis Meta Business Suite vaut lecture par l'équipe.
        data: echo ? { lastMessageAt: at, adminReadAt: at } : { lastMessageAt: at, lastInboundAt: at },
      });
      return { notifyTeam: !echo && pendingBefore === 0, name: conversation.contactName };
    });
    if (result?.notifyTeam) {
      runInBackground(notifyTeamOfMessage({ name: result.name || "Contact Messenger" }, body, "messenger").catch((err) =>
        console.error("[messenger] e-mail équipe non envoyé", err),
      ));
    }
  } catch (err) {
    if (!isUniqueViolation(err)) throw err; // doublon arrivé en même temps : déjà enregistré
  }
}

/** Traite un lot d'événements du webhook, dans l'ordre (Facebook regroupe parfois plusieurs messages). */
export async function handleWebhook(payload: WebhookPayload): Promise<void> {
  if (payload.object !== "page") return;
  for (const entry of payload.entry ?? []) {
    for (const event of entry.messaging ?? []) await handleEvent(event);
  }
}
