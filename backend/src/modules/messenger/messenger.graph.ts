import { config } from "../../config.js";
import { HttpError } from "../../lib/errors.js";
import { accessFor, GraphError, graphRequest, metaPagesReady } from "../meta/graph.js";

/**
 * Messages de la page Facebook (Messenger) et du compte Instagram relié à la page (Instagram Direct) :
 * envoi et profil du contact, avec le jeton de la page.
 * Doc : https://developers.facebook.com/docs/messenger-platform
 */

/** Une page au moins est reliée (variables d'environnement ou pages de l'admin). */
export const messengerEnabled = () => metaPagesReady();

/** Meta n'autorise une réponse « standard » que dans les 24 h qui suivent le dernier message du contact. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

export type PageChannel = "messenger" | "instagram";

const LABEL: Record<PageChannel, string> = { messenger: "Messenger", instagram: "Instagram" };

/** Erreur Graph → message clair pour l'équipe (jamais le détail technique de Meta). */
function replyError(err: unknown, channel: PageChannel): never {
  if (err instanceof GraphError) {
    // 10 / 2018278 / 2534022 : hors de la fenêtre de 24 h ; 551 : le contact n'est pas joignable.
    if (err.code === 10 || err.subcode === 2018278 || err.subcode === 2534022) {
      throw new HttpError(409, `${LABEL[channel]} refuse la réponse : plus de 24 h depuis le dernier message de ce contact. Répondez depuis Meta Business Suite.`);
    }
    if (err.code === 551) throw new HttpError(409, `Ce contact n'est plus joignable sur ${LABEL[channel]}.`);
  }
  throw new HttpError(502, `${LABEL[channel]} a refusé l'envoi du message. Réessayez ou répondez depuis Meta Business Suite.`);
}

/** Envoie un texte au contact (PSID ou IGSID) et renvoie l'identifiant du message chez Meta (mid). */
export async function sendText(contactId: string, text: string, channel: PageChannel = "messenger", accountId?: string | null): Promise<string> {
  const { token } = await accessFor(accountId);
  const message =
    channel === "messenger"
      ? { recipient: { id: contactId }, messaging_type: "RESPONSE", message: { text } }
      : { recipient: { id: contactId }, message: { text } };
  try {
    const data = await graphRequest<{ message_id: string }>("/me/messages", token, { method: "POST", body: JSON.stringify(message) }, channel);
    return data.message_id;
  } catch (err) {
    replyError(err, channel);
  }
}

/** Nom du contact (profil public pour la page) ; chaîne vide si Meta ne le donne pas. */
export async function fetchContactName(contactId: string, channel: PageChannel = "messenger", accountId?: string | null): Promise<string> {
  try {
    const { token } = await accessFor(accountId);
    const fields = channel === "instagram" ? "name,username" : "name,first_name,last_name";
    const data = await graphRequest<{ name?: string; first_name?: string; last_name?: string; username?: string }>(
      `/${encodeURIComponent(contactId)}?fields=${fields}`,
      token,
      {},
      channel,
    );
    const name = (data.name ?? [data.first_name, data.last_name].filter(Boolean).join(" ")).trim();
    return name || (data.username ? `@${data.username}` : "");
  } catch {
    return "";
  }
}
