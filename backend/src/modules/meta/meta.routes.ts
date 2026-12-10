import { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { BadRequestError, HttpError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { requirePermission } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { messengerEnabled } from "../messenger/messenger.graph.js";
import { whatsappEnabled } from "../whatsapp/whatsapp.graph.js";
import { capiEnabled } from "./capi.js";
import { accessFor, GraphError, graphRequest } from "./graph.js";

/**
 * /api/admin/meta — liaisons avec Meta vues depuis l'admin :
 * état des connexions, statistiques des campagnes publicitaires, publication d'une formation sur la page.
 */
export const adminMetaRoutes = Router();

/** Ce qui est relié (variables présentes côté serveur) : jamais les valeurs elles-mêmes. */
adminMetaRoutes.get("/status", requirePermission("parametres", "statistiques", "messages"), async (_req, res) => {
  res.json({
    messenger: (await messengerEnabled()) && Boolean(config.messenger.appSecret && config.messenger.verifyToken),
    whatsapp: whatsappEnabled() && Boolean(config.whatsapp.appSecret && config.whatsapp.verifyToken),
    conversionsApi: capiEnabled(),
    capiTestMode: Boolean(config.meta.capiTestCode),
    adsInsights: Boolean(config.meta.adAccountId && config.meta.adsToken),
  });
});

// ---------------------------------------------------------------- Statistiques des publicités

type Action = { action_type: string; value: string };
type InsightRow = {
  campaign_id?: string;
  campaign_name?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  actions?: Action[];
};

const LEAD_TYPES = ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"];
const MESSAGE_TYPES = ["onsite_conversion.messaging_conversation_started_7d"];

/** Premier type d'action trouvé (les types de prospects se recoupent : on n'additionne pas). */
const actionCount = (actions: Action[] | undefined, types: string[]) => {
  for (const type of types) {
    const found = actions?.find((a) => a.action_type === type);
    if (found) return Number(found.value) || 0;
  }
  return 0;
};

export function summarizeInsights(rows: InsightRow[]) {
  const campaigns = rows.map((row) => {
    const spend = Number(row.spend) || 0;
    const leads = actionCount(row.actions, LEAD_TYPES);
    const messages = actionCount(row.actions, MESSAGE_TYPES);
    const results = leads + messages;
    return {
      id: row.campaign_id ?? "",
      name: row.campaign_name ?? "Campagne",
      spend,
      impressions: Number(row.impressions) || 0,
      reach: Number(row.reach) || 0,
      clicks: Number(row.clicks) || 0,
      leads,
      messages,
      costPerResult: results ? spend / results : null,
    };
  });
  campaigns.sort((a, b) => b.spend - a.spend);
  const total = campaigns.reduce(
    (t, c) => ({ spend: t.spend + c.spend, impressions: t.impressions + c.impressions, clicks: t.clicks + c.clicks, leads: t.leads + c.leads, messages: t.messages + c.messages }),
    { spend: 0, impressions: 0, clicks: 0, leads: 0, messages: 0 },
  );
  const results = total.leads + total.messages;
  return { campaigns, total: { ...total, costPerResult: results ? total.spend / results : null } };
}

const PRESETS = { 7: "last_7d", 30: "last_30d", 90: "last_90d" } as const;

adminMetaRoutes.get(
  "/insights",
  requirePermission("statistiques"),
  validate({ query: z.object({ days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).default(30) }) }, () => new BadRequestError("Période invalide")),
  async (req, res) => {
    if (!config.meta.adAccountId || !config.meta.adsToken) {
      res.json({ configured: false });
      return;
    }
    const { days } = req.valid.query as { days: 7 | 30 | 90 };
    const account = `act_${encodeURIComponent(config.meta.adAccountId)}`;
    try {
      const [info, insights] = await Promise.all([
        graphRequest<{ name?: string; currency?: string }>(`/${account}?fields=name,currency`, config.meta.adsToken, {}, "ads"),
        graphRequest<{ data?: InsightRow[] }>(
          `/${account}/insights?level=campaign&date_preset=${PRESETS[days]}&fields=campaign_id,campaign_name,spend,impressions,reach,clicks,actions&limit=100`,
          config.meta.adsToken,
          {},
          "ads",
        ),
      ]);
      res.json({ configured: true, days, account: info.name ?? "", currency: info.currency ?? "", ...summarizeInsights(insights.data ?? []) });
    } catch (err) {
      if (err instanceof GraphError) {
        throw new HttpError(502, "Meta refuse la lecture des statistiques : vérifiez le compte publicitaire et le droit « ads_read » du jeton.");
      }
      throw err;
    }
  },
);

// ---------------------------------------------------------------- Publication d'une formation sur la page

/** Adresse publique de la fiche (même règle que le frontend : Académie / formations / slug). */
const ACADEMY_PATH = { fitness: "/fitness-academy", tsa: "/tunisian-security-academy" } as const;

const publishSchema = z.object({
  message: z.string().trim().max(3000).optional().default(""),
  /** Page où publier (pages reliées dans l'admin) ; vide : la page par défaut. */
  pageId: z.string().trim().regex(/^\d{1,30}$/).optional(),
});

/** Texte proposé par défaut : nom, accroche, lien vers la fiche. */
export function defaultPostMessage(formation: { name: string; headline: string; summary: string }, link: string): string {
  const pitch = formation.headline || formation.summary;
  return [formation.name, pitch, `👉 Inscriptions et programme : ${link}`].filter(Boolean).join("\n\n");
}

adminMetaRoutes.post(
  "/formations/:id/publish",
  requirePermission("contenu"),
  validate({ params: z.object({ id: z.coerce.number().int().positive() }), body: publishSchema }, () => new BadRequestError("Requête invalide")),
  async (req, res) => {
    if (!(await messengerEnabled())) throw new HttpError(503, "La page Facebook n'est pas reliée au site (jeton de la page manquant).");
    const { id } = req.valid.params as { id: number };
    const { message, pageId: target } = req.valid.body as z.infer<typeof publishSchema>;
    const formation = await prisma.formation.findUnique({ where: { id }, select: { slug: true, name: true, headline: true, summary: true, status: true, academy: true } });
    if (!formation) throw new NotFoundError("Formation introuvable");
    if (formation.status !== "published") throw new HttpError(409, "Publiez d'abord la formation sur le site : la page Facebook renverrait vers une page introuvable.");

    const link = `${config.siteUrl}${ACADEMY_PATH[formation.academy]}/formations/${formation.slug}`;
    const { token, id: pageId } = await accessFor(target);
    if (target && pageId !== target) throw new HttpError(404, "Cette page n'est pas reliée au site.");
    try {
      const post = await graphRequest<{ id: string }>(`/${pageId ?? "me"}/feed`, token, {
        method: "POST",
        body: JSON.stringify({ message: message || defaultPostMessage(formation, link), link }),
      }, "page");
      res.status(201).json({ postId: post.id, url: `https://www.facebook.com/${post.id}` });
    } catch (err) {
      if (err instanceof GraphError) {
        throw new HttpError(502, "Facebook a refusé la publication : vérifiez que l'application a le droit « pages_manage_posts » sur la page.");
      }
      throw err;
    }
  },
);
