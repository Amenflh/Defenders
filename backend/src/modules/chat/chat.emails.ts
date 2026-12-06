import { config } from "../../config.js";
import type { ChatChannel } from "../../generated/prisma/client.js";
import { brand, button, callout, esc, escMultiline, heading, layout, logoAttachment, paragraph, sendMail } from "../../lib/email.js";

const CHANNEL_TEXT: Record<ChatChannel, string> = {
  site: "le site",
  messenger: "la page Facebook (Messenger)",
  instagram: "Instagram (Direct)",
  whatsapp: "WhatsApp",
};
const CHANNEL_NAME: Record<ChatChannel, string> = { site: "Site", messenger: "Messenger", instagram: "Instagram", whatsapp: "WhatsApp" };

/**
 * Prévient l'équipe qu'un client a écrit dans la discussion.
 * Envoyé une seule fois par série de messages non lus (voir postClientMessage).
 */
export async function notifyTeamOfMessage(
  client: { name: string; email?: string },
  body: string,
  channel: ChatChannel = "site",
): Promise<void> {
  if (!config.smtp.contactTo) return;
  const preview = body.length > 600 ? `${body.slice(0, 600)}…` : body;
  const html = layout({
    title: `Nouveau message de ${client.name}`,
    preheader: preview.slice(0, 120),
    content: `
      ${heading("Nouveau message", esc(client.name))}
      ${paragraph(
        channel !== "site"
          ? `${esc(client.name)} vous a écrit sur ${CHANNEL_TEXT[channel]} :`
          : `${esc(client.name)} (${esc(client.email ?? "")}) vous a écrit depuis son espace client :`,
      )}
      ${callout(escMultiline(preview))}
      ${button("Répondre dans l'administration", `${config.siteUrl}/admin?tab=messages`)}
    `,
  });
  await sendMail({
    to: config.smtp.contactTo,
    ...(client.email ? { replyTo: client.email } : {}),
    subject: `💬 ${channel !== "site" ? `${CHANNEL_NAME[channel]} · ` : ""}Nouveau message de ${client.name} — ${brand.name}`,
    html,
    attachments: logoAttachment(),
  });
}
