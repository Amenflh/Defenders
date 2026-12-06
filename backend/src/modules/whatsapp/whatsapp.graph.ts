import { config } from "../../config.js";
import { HttpError } from "../../lib/errors.js";
import { GraphError, graphRequest } from "../meta/graph.js";

/**
 * WhatsApp Business Cloud API : envoi des réponses de l'équipe.
 * Doc : https://developers.facebook.com/docs/whatsapp/cloud-api
 */

export const whatsappEnabled = () => Boolean(config.whatsapp.accessToken && config.whatsapp.phoneNumberId);

/** Envoie un texte au numéro du contact (wa_id) ; renvoie l'identifiant du message (wamid). */
export async function sendWhatsappText(waId: string, text: string): Promise<string> {
  try {
    const data = await graphRequest<{ messages?: { id: string }[] }>(
      `/${encodeURIComponent(config.whatsapp.phoneNumberId)}/messages`,
      config.whatsapp.accessToken,
      { method: "POST", body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: waId, type: "text", text: { body: text, preview_url: true } }) },
      "whatsapp",
    );
    const id = data.messages?.[0]?.id;
    if (!id) throw new GraphError("Réponse sans identifiant", 502);
    return id;
  } catch (err) {
    // 131047 : plus de 24 h depuis le dernier message du contact (il faut un modèle approuvé).
    if (err instanceof GraphError && err.code === 131047) {
      throw new HttpError(409, "WhatsApp refuse la réponse : plus de 24 h depuis le dernier message de ce contact. Répondez depuis l'application WhatsApp Business.");
    }
    if (err instanceof GraphError && (err.code === 131026 || err.code === 131030)) {
      throw new HttpError(409, "Ce numéro n'est pas joignable sur WhatsApp.");
    }
    throw new HttpError(502, "WhatsApp a refusé l'envoi du message. Réessayez ou répondez depuis l'application WhatsApp Business.");
  }
}
