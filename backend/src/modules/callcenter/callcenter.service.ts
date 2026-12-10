import { Prisma, type CallStatus } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { messengerEnabled, sendText, type PageChannel } from "../messenger/messenger.graph.js";
import { extractName, extractPhone, guessLanguage, normalizePhone } from "./phone.js";

/**
 * Centre d'appel : chaque numéro reçu (message, inscription, publicité) devient un contact à appeler, un seul
 * par numéro. Messagerie Facebook / Instagram : au premier message sans numéro, une réponse automatique demande
 * le numéro ; si le contact écrit encore sans le donner, la conversation passe « admin doit répondre ».
 */

type Lang = "fr" | "en" | "ar";
export type CallCenterSettings = { autoReply: boolean; ask: Record<Lang, string>; thanks: Record<Lang, string> };

export const DEFAULT_SETTINGS: CallCenterSettings = {
  autoReply: true,
  ask: {
    fr: "Merci pour votre message ! Laissez-nous votre numéro de téléphone et notre équipe vous appelle pour tout vous expliquer.",
    en: "Thank you for your message! Leave us your phone number and our team will call you to explain everything.",
    ar: "شكرا على رسالتك! اترك لنا رقم هاتفك وسيتصل بك فريقنا ليشرح لك كل التفاصيل.",
  },
  thanks: {
    fr: "Merci ! Notre équipe vous appelle très bientôt.",
    en: "Thank you! Our team will call you very soon.",
    ar: "شكرا! سيتصل بك فريقنا قريبا جدا.",
  },
};

export async function getCallCenterSettings(): Promise<CallCenterSettings> {
  const row = await prisma.siteSetting.findUnique({ where: { key: "callcenter" } });
  let value: Partial<CallCenterSettings> = {};
  try {
    value = row ? (JSON.parse(row.value) as Partial<CallCenterSettings>) : {};
  } catch {
    // Réglage illisible : textes par défaut.
  }
  const pick = (saved: Partial<Record<Lang, string>> | undefined, fallback: Record<Lang, string>) =>
    Object.fromEntries((["fr", "en", "ar"] as const).map((l) => [l, saved?.[l]?.trim() || fallback[l]])) as Record<Lang, string>;
  return {
    autoReply: value.autoReply ?? DEFAULT_SETTINGS.autoReply,
    ask: pick(value.ask, DEFAULT_SETTINGS.ask),
    thanks: pick(value.thanks, DEFAULT_SETTINGS.thanks),
  };
}

export const SOURCE_LABEL: Record<string, string> = {
  messenger: "Messenger",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  site: "Inscription du site",
  facebook: "Publicité Facebook",
  manuel: "Ajout manuel",
};

/** Un contact déjà classé « sans suite » qui revient repasse « à appeler ». */
const REOPEN: CallStatus[] = ["pas_de_reponse", "pas_interesse"];

/**
 * Ajoute le numéro au centre d'appel, ou complète le contact existant (nom, conversation, inscription).
 * Renvoie l'id du contact et s'il vient d'être créé. Ne lève jamais d'erreur pour un numéro invalide.
 */
export async function upsertLead(input: {
  phone: string;
  name?: string;
  source: string;
  conversationId?: number | null;
  registrationId?: string | null;
  interest?: string;
}): Promise<{ id: number; created: boolean } | null> {
  const phone = normalizePhone(input.phone);
  if (!phone) return null;
  const label = SOURCE_LABEL[input.source] ?? input.source;
  const existing = await prisma.callLead.findUnique({ where: { phone } });
  if (existing) {
    const reopen = REOPEN.includes(existing.status);
    await prisma.callLead.update({
      where: { id: existing.id },
      data: {
        ...(!existing.name && input.name ? { name: input.name.slice(0, 120) } : {}),
        ...(!existing.conversationId && input.conversationId ? { conversationId: input.conversationId } : {}),
        ...(input.registrationId ? { registrationId: input.registrationId } : {}),
        ...(!existing.interest && input.interest ? { interest: input.interest.slice(0, 200) } : {}),
        ...(reopen ? { status: "a_appeler" as const } : {}),
        events: { create: { note: `Nouveau contact : ${label}`, ...(reopen ? { status: "a_appeler" as const } : {}) } },
      },
    });
    return { id: existing.id, created: false };
  }
  try {
    const lead = await prisma.callLead.create({
      data: {
        phone,
        name: (input.name ?? "").slice(0, 120),
        source: input.source,
        conversationId: input.conversationId ?? null,
        registrationId: input.registrationId ?? null,
        interest: (input.interest ?? "").slice(0, 200),
        events: { create: { status: "a_appeler", note: `Ajouté automatiquement : ${label}` } },
      },
      select: { id: true },
    });
    return { id: lead.id, created: true };
  } catch (err) {
    // Le même numéro arrivé deux fois en même temps : l'autre passage l'a créé.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return upsertLead(input);
    throw err;
  }
}

/** Inscription (site ou publicité) : jamais bloquante si le centre d'appel échoue. */
export async function leadFromRegistration(registration: { id: string; phone: string; firstName: string; lastName: string }, source: "site" | "facebook", interest = "") {
  try {
    await upsertLead({ phone: registration.phone, name: `${registration.firstName} ${registration.lastName}`.trim(), source, registrationId: registration.id, interest });
  } catch (err) {
    console.error("[appels] inscription non ajoutée au centre d'appel", err);
  }
}

/** Message automatique envoyé au contact et enregistré dans la conversation (sans la marquer « lue »). */
async function sendAutomatic(conversationId: number, contactId: string, channel: PageChannel, body: string, accountId: string | null) {
  const externalId = await sendText(contactId, body, channel, accountId);
  await prisma.chatMessage.upsert({
    where: { externalId },
    create: { conversationId, sender: "admin", body, externalId, automatic: true },
    update: { automatic: true },
  });
  await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: new Date() } });
}

/**
 * Après un nouveau message d'un contact. Messenger / Instagram : numéro → centre d'appel (+ remerciement) ;
 * premier message sans numéro → réponse automatique ; sinon → « admin doit répondre ».
 * WhatsApp : le numéro est celui du contact, il entre directement au centre d'appel.
 */
export async function afterInboundMessage(input: { channel: "messenger" | "instagram" | "whatsapp"; conversationId: number; contactId: string; body: string }) {
  const { channel, conversationId, contactId, body } = input;
  try {
    const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { contactName: true, autoReplyAt: true, metaAccountId: true } });
    if (!conversation) return;
    const written = extractPhone(body);

    if (channel === "whatsapp") {
      await upsertLead({ phone: written ?? `+${contactId}`, name: extractName(body) || conversation.contactName, source: "whatsapp", conversationId });
      await prisma.conversation.update({ where: { id: conversationId }, data: { needsReply: true } });
      return;
    }

    const settings = await getCallCenterSettings();
    const canSend = settings.autoReply && (await messengerEnabled());
    const lang = guessLanguage(body);

    if (written) {
      const lead = await upsertLead({ phone: written, name: extractName(body) || conversation.contactName, source: channel, conversationId });
      // Numéro reçu : plus besoin qu'un admin réponde ; remerciement si la demande automatique a été faite.
      await prisma.conversation.update({ where: { id: conversationId }, data: { needsReply: !lead } });
      if (lead?.created && canSend && conversation.autoReplyAt) await sendAutomatic(conversationId, contactId, channel, settings.thanks[lang], conversation.metaAccountId);
      return;
    }

    if (!conversation.autoReplyAt && canSend) {
      // Une seule réponse automatique par conversation, même si deux messages arrivent ensemble.
      const claimed = await prisma.conversation.updateMany({ where: { id: conversationId, autoReplyAt: null }, data: { autoReplyAt: new Date() } });
      if (claimed.count === 1) {
        await sendAutomatic(conversationId, contactId, channel, settings.ask[lang], conversation.metaAccountId);
        return;
      }
    }
    await prisma.conversation.update({ where: { id: conversationId }, data: { needsReply: true } });
  } catch (err) {
    // Le message reste enregistré : l'équipe le voit et répond à la main.
    console.error(`[appels] traitement automatique impossible (${channel})`, err);
    await prisma.conversation.update({ where: { id: conversationId }, data: { needsReply: true } }).catch(() => {});
  }
}
