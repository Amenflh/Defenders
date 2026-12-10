import { afterInboundMessage } from "../callcenter/callcenter.service.js";
import { ensureConversation, MAX_BODY, recordMessage } from "../meta/inbox.js";

/**
 * Webhook WhatsApp (objet « whatsapp_business_account », champ « messages ») : chaque message reçu
 * arrive dans la messagerie de l'équipe, une conversation par numéro.
 */

type WaMessage = {
  from?: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; filename?: string };
  location?: { latitude?: number; longitude?: number; name?: string };
  referral?: { source_id?: string; source_type?: string; headline?: string };
};
type WaValue = { messages?: WaMessage[]; contacts?: { wa_id?: string; profile?: { name?: string } }[] };
export type WhatsappPayload = { object?: string; entry?: { changes?: { field?: string; value?: WaValue }[] }[] };

const LABELS: Record<string, string> = {
  image: "Image",
  video: "Vidéo",
  audio: "Message vocal",
  voice: "Message vocal",
  document: "Fichier",
  sticker: "Autocollant",
  location: "Position",
  contacts: "Contact partagé",
};

/** Texte enregistré : le texte du message, ou le type de pièce jointe avec sa légende. */
export function describeWhatsapp(message: WaMessage): string {
  const text = message.text?.body ?? message.button?.text ?? message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title;
  if (text?.trim()) return text.trim().slice(0, MAX_BODY);
  const type = message.type ?? "";
  if (type === "location" && message.location) {
    const { latitude, longitude, name } = message.location;
    return `📎 Position${name ? ` (${name})` : ""} : https://maps.google.com/?q=${latitude},${longitude}`;
  }
  if (!LABELS[type]) return type === "reaction" || type === "unsupported" || !type ? "" : "📎 Message non pris en charge";
  const media = message[type as "image" | "video" | "document"];
  const caption = media && "caption" in media ? media.caption : undefined;
  const filename = type === "document" ? message.document?.filename : undefined;
  return `📎 ${LABELS[type]}${filename ? ` : ${filename}` : ""}${caption ? `\n${caption}` : ""}`.slice(0, MAX_BODY);
}

export async function handleWhatsappWebhook(payload: WhatsappPayload): Promise<void> {
  if (payload.object !== "whatsapp_business_account") return;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages" || !change.value) continue;
      const names = new Map((change.value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name ?? ""]));
      for (const message of change.value.messages ?? []) {
        if (!message.from) continue;
        const body = describeWhatsapp(message);
        if (!body) continue;
        const from = message.from;
        // Publicité « Cliquer pour WhatsApp » : mémorisée comme pour Messenger.
        const ad = message.referral?.source_type === "ad" && message.referral.source_id ? { id: message.referral.source_id, title: message.referral.headline ?? null } : null;
        const conversationId = await ensureConversation("whatsapp", from, async () => names.get(from) || `+${from}`, ad);
        const inserted = await recordMessage({
          channel: "whatsapp",
          conversationId,
          body,
          externalId: message.id ?? null,
          at: message.timestamp ? new Date(Number(message.timestamp) * 1000) : new Date(),
          echo: false,
        });
        if (inserted) await afterInboundMessage({ channel: "whatsapp", conversationId, contactId: from, body });
      }
    }
  }
}
