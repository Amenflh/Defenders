import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../../config.js";
import { ensureConversation, MAX_BODY, recordMessage } from "../meta/inbox.js";
import { afterInboundMessage } from "../callcenter/callcenter.service.js";
import { handleLeadgen, type LeadgenChange } from "../meta/leads.service.js";
import { fetchContactName, type PageChannel } from "./messenger.graph.js";

/**
 * Webhook de la page Facebook et du compte Instagram relié :
 * - messages et clics de boutons du contact, échos des messages envoyés par la page (depuis le site ou
 *   Meta Business Suite), origine publicitaire (referral) → messagerie de l'équipe ;
 * - formulaires instantanés des publicités (champ « leadgen ») → demandes de l'admin.
 */

type Referral = { source?: string; type?: string; ad_id?: string; ads_context_data?: { ad_title?: string } };
type Attachment = { type?: string; payload?: { url?: string; title?: string } | null };
type MessagingEvent = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: Attachment[]; referral?: Referral };
  postback?: { title?: string; payload?: string; referral?: Referral };
  referral?: Referral;
};
export type WebhookPayload = { object?: string; entry?: { id?: string; messaging?: MessagingEvent[]; changes?: LeadgenChange[] }[] };

const ATTACHMENT_LABELS: Record<string, string> = {
  image: "Image",
  video: "Vidéo",
  audio: "Message vocal",
  file: "Fichier",
  sticker: "Autocollant",
  location: "Position",
  fallback: "Lien",
  template: "Message enrichi",
  share: "Publication partagée",
  story_mention: "Mention dans une story",
  ig_reel: "Reel",
  reel: "Reel",
};

/** Signature X-Hub-Signature-256 : HMAC-SHA256 du corps brut avec la clé secrète de l'application. */
export function isValidSignature(rawBody: Buffer, header: string | undefined, secret = config.messenger.appSecret): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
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

async function handleEvent(event: MessagingEvent, channel: PageChannel, accountId: string | null): Promise<void> {
  if (event.message?.is_deleted) return;
  const echo = event.message?.is_echo === true;
  // Écho : message envoyé PAR la page, le contact est le destinataire.
  const contactId = echo ? event.recipient?.id : event.sender?.id;
  if (!contactId) return;

  const referral = event.referral ?? event.postback?.referral ?? event.message?.referral;
  const body = event.message ? describeMessage(event.message) : (event.postback?.title || event.postback?.payload || "").slice(0, MAX_BODY);
  // Accusés de lecture / de remise, réactions… : rien à afficher.
  if (!body && !referral?.ad_id) return;

  const ad = referral?.ad_id ? { id: referral.ad_id, title: referral.ads_context_data?.ad_title ?? null } : null;
  const conversationId = await ensureConversation(channel, contactId, () => fetchContactName(contactId, channel, accountId), ad, accountId);
  if (!body) return;

  const inserted = await recordMessage({
    channel,
    conversationId,
    body,
    externalId: event.message?.mid ?? null,
    at: event.timestamp ? new Date(event.timestamp) : new Date(),
    echo,
  });
  // Nouveau message du contact : numéro → centre d'appel, sinon réponse automatique ou « admin doit répondre ».
  if (inserted && !echo) await afterInboundMessage({ channel, conversationId, contactId, body });
}

/** Traite un lot d'événements du webhook, dans l'ordre (Meta regroupe parfois plusieurs messages). */
export async function handleWebhook(payload: WebhookPayload): Promise<void> {
  const channel: PageChannel | null = payload.object === "page" ? "messenger" : payload.object === "instagram" ? "instagram" : null;
  if (!channel) return;
  for (const entry of payload.entry ?? []) {
    // entry.id : la page Facebook (Messenger) ou le compte Instagram qui reçoit l'événement.
    for (const event of entry.messaging ?? []) await handleEvent(event, channel, entry.id ?? null);
    if (channel === "messenger") for (const change of entry.changes ?? []) await handleLeadgen(change);
  }
}
