import { leadFromRegistration } from "../callcenter/callcenter.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { runInBackground } from "../../lib/background.js";
import { sendRegistrationEmails } from "../registrations/registrations.emails.js";
import { toRegistrationDto } from "../registrations/registrations.service.js";
import { accessFor, graphRequest } from "./graph.js";

/**
 * Lead Ads : chaque formulaire instantané rempli depuis une publicité Facebook / Instagram arrive
 * dans les demandes de l'admin (onglet inscriptions), comme une demande d'information du site.
 * Webhook de la page, champ « leadgen » ; les réponses sont lues avec le jeton de la page (droit leads_retrieval).
 */

export type LeadgenChange = { field?: string; value?: { leadgen_id?: string; form_id?: string; ad_id?: string; page_id?: string; created_time?: number } };

type Lead = {
  id: string;
  created_time?: string;
  ad_name?: string;
  campaign_name?: string;
  form_id?: string;
  field_data?: { name: string; values?: string[] }[];
};

/** Noms de champs courants des formulaires instantanés (questions préremplies de Meta). */
const KNOWN: Record<string, "firstName" | "lastName" | "fullName" | "email" | "phone" | "city"> = {
  first_name: "firstName",
  last_name: "lastName",
  full_name: "fullName",
  email: "email",
  phone_number: "phone",
  phone: "phone",
  city: "city",
};

/** Réponses du formulaire → champs d'une demande ; les questions personnalisées vont dans le message. */
export function mapLead(lead: Lead) {
  const fields: Partial<Record<"firstName" | "lastName" | "fullName" | "email" | "phone" | "city", string>> = {};
  const extra: string[] = [];
  for (const field of lead.field_data ?? []) {
    const value = (field.values ?? []).join(", ").trim();
    if (!value) continue;
    const known = KNOWN[field.name.toLowerCase()];
    if (known && !fields[known]) fields[known] = value;
    else extra.push(`${field.name.replace(/_/g, " ")} : ${value}`);
  }
  let { firstName = "", lastName = "" } = fields;
  if (!firstName && fields.fullName) {
    const [first, ...rest] = fields.fullName.split(/\s+/);
    firstName = first;
    lastName = lastName || rest.join(" ");
  }
  const origin = [lead.campaign_name, lead.ad_name].filter(Boolean).join(" · ");
  return {
    firstName: (firstName || "Prospect").slice(0, 60),
    lastName: (lastName || "Facebook").slice(0, 60),
    email: (fields.email ?? "").slice(0, 254),
    phone: (fields.phone ?? "").slice(0, 40),
    city: (fields.city ?? "").slice(0, 80),
    message: [`Formulaire de publicité Facebook${origin ? ` (${origin})` : ""}.`, ...extra].join("\n").slice(0, 2000),
    sourceAd: origin.slice(0, 300) || null,
  };
}

/** Date de Meta (« 2026-01-05T10:00:00+0000 ») ; absente ou illisible : maintenant. */
function leadDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Lit le prospect chez Meta et l'enregistre (une seule fois, même si le webhook est renvoyé). */
export async function handleLeadgen(change: LeadgenChange): Promise<void> {
  const leadId = change.value?.leadgen_id;
  if (change.field !== "leadgen" || !leadId) return;
  if (await prisma.registration.findUnique({ where: { externalId: leadId }, select: { id: true } })) return;

  // Formulaire d'une des pages reliées : son jeton (sinon la page des variables d'environnement).
  const pageId = change.value?.page_id ?? null;
  const { token } = await accessFor(pageId);
  const lead = await graphRequest<Lead>(`/${encodeURIComponent(leadId)}?fields=created_time,field_data,ad_name,campaign_name,form_id`, token, {}, "leads");
  const data = mapLead(lead);
  try {
    const row = await prisma.registration.create({
      data: {
        ...data,
        profile: "demande-info",
        availability: "non-precisee",
        source: "facebook",
        sourcePageId: pageId,
        externalId: leadId,
        createdAt: leadDate(lead.created_time),
      },
      include: { formations: { select: { formation: { select: { slug: true, position: true } } } } },
    });
    console.info(`[leads] nouveau prospect Facebook ${row.id}`);
    await leadFromRegistration(row, "facebook", lead.ad_name ?? "");
    const registration = toRegistrationDto(row);
    // Sans e-mail (formulaire sans cette question) : seule l'équipe est prévenue.
    runInBackground(sendRegistrationEmails(registration, undefined, { confirmation: Boolean(registration.email) }).catch((err) =>
      console.error(`[leads] e-mails non envoyés pour ${row.id}`, err),
    ));
  } catch (err) {
    // Même prospect reçu deux fois en même temps : déjà enregistré.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
  }
}
