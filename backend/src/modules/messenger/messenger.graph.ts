import { config } from "../../config.js";
import { HttpError } from "../../lib/errors.js";

/**
 * Appels à l'API Graph de Meta pour la page Facebook (envoi de messages, profil d'un contact).
 * Doc : https://developers.facebook.com/docs/messenger-platform
 */

export const messengerEnabled = () => Boolean(config.messenger.pageAccessToken);

/** Facebook n'autorise une réponse « standard » que dans les 24 h qui suivent le dernier message du contact. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number } };

async function graph<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(`${config.messenger.graphUrl}${path}`);
  url.searchParams.set("access_token", config.messenger.pageAccessToken);
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const data = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || data.error) {
    const { message = `HTTP ${res.status}`, code, error_subcode: subcode } = data.error ?? {};
    console.error("[messenger] erreur Graph", { path: path.split("?")[0], code, subcode, message });
    // 10 / 2018278 : hors de la fenêtre de 24 h ; 551 : le contact n'est pas joignable.
    if (code === 10 || subcode === 2018278) {
      throw new HttpError(409, "Facebook refuse la réponse : plus de 24 h depuis le dernier message de ce contact. Répondez depuis Meta Business Suite.");
    }
    if (code === 551) throw new HttpError(409, "Ce contact n'est plus joignable sur Messenger.");
    throw new HttpError(502, "Facebook a refusé l'envoi du message. Réessayez ou répondez depuis Meta Business Suite.");
  }
  return data;
}

/** Envoie un texte au contact (PSID) et renvoie l'identifiant du message chez Facebook (mid). */
export async function sendText(psid: string, text: string): Promise<string> {
  const data = await graph<{ message_id: string }>("/me/messages", {
    method: "POST",
    body: JSON.stringify({ recipient: { id: psid }, messaging_type: "RESPONSE", message: { text } }),
  });
  return data.message_id;
}

/** Nom du contact (profil public pour la page) ; chaîne vide si Facebook ne le donne pas. */
export async function fetchContactName(psid: string): Promise<string> {
  try {
    const data = await graph<{ name?: string; first_name?: string; last_name?: string }>(`/${encodeURIComponent(psid)}?fields=name,first_name,last_name`);
    return (data.name ?? [data.first_name, data.last_name].filter(Boolean).join(" ")).trim();
  } catch {
    return "";
  }
}
