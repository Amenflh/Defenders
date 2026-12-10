import { Router } from "express";
import { config } from "../../config.js";
import { HttpError } from "../../lib/errors.js";
import { brand, button, detailsTable, esc, heading, layout, logoAttachment, paragraph, sendMail } from "../../lib/email.js";
import { prisma } from "../../lib/prisma.js";
import { checkPageTokens } from "../meta/graph.js";
import { SOURCE_LABEL } from "./callcenter.service.js";

/**
 * E-mail du matin : à chaque membre de l'équipe, ses contacts à appeler aujourd'hui (à appeler + rappels du jour
 * ou en retard). Les contacts sans responsable partent à l'adresse de l'équipe (CONTACT_TO).
 */

const STATUS_TEXT: Record<string, string> = { a_appeler: "À appeler", rappeler: "Rappeler" };

/** Fin de la journée à Tunis (UTC+1, sans heure d'été). */
export const endOfTunisDay = (now = new Date()) => {
  const local = new Date(now.getTime() + 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - 3_600_000);
};

const time = (date: Date) => date.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" });

type DueLead = { name: string; phone: string; status: string; callbackAt: Date | null; interest: string; source: string; assignee: { email: string; name: string } | null };

function digestHtml(name: string, leads: DueLead[]): string {
  const now = new Date();
  const rows = leads.map((lead): [string, string] => {
    const late = lead.callbackAt && lead.callbackAt < now;
    const when = lead.status === "rappeler" && lead.callbackAt ? ` · ${late ? "<strong>en retard</strong>, " : ""}${esc(time(lead.callbackAt))}` : "";
    return [
      lead.name || "Sans nom",
      `<a href="tel:${esc(lead.phone)}" style="color:inherit;font-weight:bold;">${esc(lead.phone)}</a><br>${esc(STATUS_TEXT[lead.status] ?? lead.status)}${when}` +
        `<br><span style="color:#6b6b6b;">${esc(SOURCE_LABEL[lead.source] ?? lead.source)}${lead.interest ? ` · ${esc(lead.interest)}` : ""}</span>`,
    ];
  });
  return layout({
    title: `${leads.length} contact${leads.length > 1 ? "s" : ""} à appeler aujourd'hui`,
    preheader: `${leads.length} contact${leads.length > 1 ? "s" : ""} à appeler aujourd'hui`,
    content: `
      ${heading("Centre d'appel", `Bonjour ${esc(name)}`)}
      ${paragraph(`Voici les <strong>${leads.length}</strong> contact${leads.length > 1 ? "s" : ""} à appeler aujourd'hui. Notez le résultat de chaque appel dans le centre d'appel.`)}
      ${detailsTable(rows.slice(0, 60))}
      ${rows.length > 60 ? paragraph(`… et ${rows.length - 60} autres.`) : ""}
      ${button("Ouvrir le centre d'appel", `${config.siteUrl}/admin/appels`)}
    `,
  });
}

/** Envoie les e-mails du jour ; renvoie le nombre d'e-mails envoyés. */
export async function sendDailyCallDigest(): Promise<{ sent: number; leads: number }> {
  const leads: DueLead[] = await prisma.callLead.findMany({
    where: { OR: [{ status: "rappeler", callbackAt: { lte: endOfTunisDay() } }, { status: "a_appeler" }] },
    select: { name: true, phone: true, status: true, callbackAt: true, interest: true, source: true, assignee: { select: { email: true, name: true } } },
    orderBy: [{ callbackAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: 2000,
  });
  const groups = new Map<string, { name: string; leads: DueLead[] }>();
  for (const lead of leads) {
    const to = lead.assignee?.email ?? config.smtp.contactTo;
    if (!to) continue;
    const group = groups.get(to) ?? { name: lead.assignee?.name.split(" ")[0] ?? "l'équipe", leads: [] };
    group.leads.push(lead);
    groups.set(to, group);
  }
  let sent = 0;
  for (const [to, group] of groups) {
    const ok = await sendMail({
      to,
      subject: `📞 ${group.leads.length} contact${group.leads.length > 1 ? "s" : ""} à appeler aujourd'hui — ${brand.name}`,
      html: digestHtml(group.name, group.leads),
      attachments: logoAttachment(),
    }).catch((err) => {
      console.error(`[appels] e-mail du matin non envoyé à ${to}`, err);
      return false;
    });
    if (ok) sent += 1;
  }
  return { sent, leads: leads.length };
}

/** /api/cron — tâches planifiées (Vercel Cron, chaque matin). Protégées par CRON_SECRET. */
export const cronRoutes = Router();
cronRoutes.use((req, _res, next) => {
  if (!config.cronSecret) throw new HttpError(503, "Tâches planifiées désactivées (CRON_SECRET absent)");
  if (req.headers.authorization !== `Bearer ${config.cronSecret}`) throw new HttpError(401, "Clé invalide");
  next();
});
cronRoutes.get("/appels", async (_req, res) => {
  const digest = await sendDailyCallDigest();
  res.json({ ...digest, expiredPages: await alertExpiredPages() });
});

/**
 * Pages Facebook dont Meta refuse le jeton : e-mail à l'équipe (CONTACT_TO), sinon leurs messages
 * n'arrivent plus sans que personne ne le voie. Renvoie le nombre de pages à reconnecter.
 */
export async function alertExpiredPages(): Promise<number> {
  const broken = await checkPageTokens().catch((err) => {
    console.error("[pages] vérification des jetons impossible", err);
    return [];
  });
  if (broken.length && config.smtp.contactTo) {
    const names = broken.map((p) => `<strong>${esc(p.name)}</strong>`).join(", ");
    await sendMail({
      to: config.smtp.contactTo,
      subject: `⚠️ ${broken.length > 1 ? `${broken.length} pages Facebook à reconnecter` : "Une page Facebook à reconnecter"} — ${brand.name}`,
      html: layout({
        title: "Page Facebook à reconnecter",
        preheader: "Les messages de cette page n'arrivent plus sur le site.",
        content: `
          ${heading("Pages Facebook & Instagram", "Connexion expirée")}
          ${paragraph(`Facebook refuse la connexion de : ${names}. Ses messages, ses formulaires de publicité et les réponses automatiques ne passent plus tant que la page n'est pas reconnectée.`)}
          ${button("Reconnecter la page", `${config.siteUrl}/admin/pages-meta`)}
        `,
      }),
      attachments: logoAttachment(),
    }).catch((err) => console.error("[pages] e-mail « page à reconnecter » non envoyé", err));
  }
  return broken.length;
}
