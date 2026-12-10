import { Router } from "express";
import { z } from "zod";
import { Prisma, type CallStatus } from "../../generated/prisma/client.js";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { requirePermission } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { DEFAULT_SETTINGS, getCallCenterSettings, SOURCE_LABEL } from "./callcenter.service.js";
import { normalizePhone } from "./phone.js";

/** /api/admin/appels — centre d'appel de l'équipe (droit « appels »). */
export const adminCallRoutes = Router();
adminCallRoutes.use(requirePermission("appels"));

const STATUSES = ["a_appeler", "pas_de_reponse", "rappeler", "interesse", "inscrit", "pas_interesse"] as const satisfies readonly CallStatus[];
const notFound = () => new NotFoundError("Contact introuvable");
const idParams = z.object({ id: z.coerce.number().int().positive() });

const listQuery = z.object({
  status: z.enum(STATUSES).optional(),
  source: z.string().trim().max(20).optional(),
  /** Page Facebook d'origine (id de page ; son compte Instagram compte aussi). */
  compte: z.string().trim().max(40).optional(),
  q: z.string().trim().max(100).optional(),
  /** aujourdhui : rappels du jour et en retard ; nouveaux : jamais appelés. */
  vue: z.enum(["tous", "aujourdhui", "nouveaux", "moi"]).default("tous"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().refine((n) => [10, 25, 50, 100].includes(n)).default(25),
});

const endOfToday = () => {
  // Journée de Tunis (UTC+1, sans heure d'été).
  const now = new Date(Date.now() + 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - 3_600_000);
};

/** Ids d'une page reliée : la page et son compte Instagram. */
async function accountIds(pageId: string): Promise<string[]> {
  const page = await prisma.metaPage.findUnique({ where: { pageId }, select: { instagramId: true } });
  return [pageId, ...(page?.instagramId ? [page.instagramId] : [])];
}

async function whereFor(query: z.infer<typeof listQuery>, userId: number): Promise<Prisma.CallLeadWhereInput> {
  const and: Prisma.CallLeadWhereInput[] = [];
  if (query.compte) {
    const ids = await accountIds(query.compte);
    and.push({ OR: [{ conversation: { metaAccountId: { in: ids } } }, { registration: { sourcePageId: query.compte } }] });
  }
  if (query.status) and.push({ status: query.status });
  if (query.source) and.push({ source: query.source });
  if (query.q) {
    const digits = query.q.replace(/\D/g, "");
    and.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { interest: { contains: query.q, mode: "insensitive" } },
        { note: { contains: query.q, mode: "insensitive" } },
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
      ],
    });
  }
  if (query.vue === "aujourdhui") and.push({ OR: [{ status: "rappeler", callbackAt: { lte: endOfToday() } }, { status: "a_appeler" }] });
  if (query.vue === "nouveaux") and.push({ attempts: 0, status: "a_appeler" });
  if (query.vue === "moi") and.push({ assigneeId: userId });
  return and.length ? { AND: and } : {};
}

const leadSelect = {
  id: true,
  phone: true,
  name: true,
  source: true,
  status: true,
  callbackAt: true,
  note: true,
  interest: true,
  attempts: true,
  lastCallAt: true,
  createdAt: true,
  updatedAt: true,
  conversationId: true,
  registrationId: true,
  assignee: { select: { id: true, name: true } },
  conversation: { select: { channel: true, needsReply: true, metaAccountId: true } },
  registration: { select: { sourcePageId: true } },
} satisfies Prisma.CallLeadSelect;

adminCallRoutes.get("/", validate({ query: listQuery }), async (req, res) => {
  const query = req.valid.query as z.infer<typeof listQuery>;
  const where = await whereFor(query, req.user!.id);
  const today = endOfToday();
  const [leads, total, byStatus, due, overdue, team] = await Promise.all([
    prisma.callLead.findMany({
      where,
      select: leadSelect,
      // Rappels datés d'abord (les plus proches), puis les plus récents.
      orderBy: query.vue === "aujourdhui" ? [{ callbackAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] : [{ createdAt: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.callLead.count({ where }),
    prisma.callLead.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.callLead.count({ where: { OR: [{ status: "rappeler", callbackAt: { lte: today } }, { status: "a_appeler" }] } }),
    prisma.callLead.count({ where: { status: "rappeler", callbackAt: { lt: new Date() } } }),
    prisma.user.findMany({
      where: { OR: [{ role: "admin" }, { role: "staff", permissions: { has: "appels" } }] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<CallStatus, number>;
  for (const group of byStatus) counts[group.status] = group._count._all;
  res.json({ leads, total, page: query.page, pages: Math.max(1, Math.ceil(total / query.limit)), counts, due, overdue, team, sources: SOURCE_LABEL });
});

/** Compteur du menu : contacts à traiter aujourd'hui (à appeler + rappels du jour ou en retard). */
adminCallRoutes.get("/due", async (_req, res) => {
  res.json({ due: await prisma.callLead.count({ where: { OR: [{ status: "rappeler", callbackAt: { lte: endOfToday() } }, { status: "a_appeler" }] } }) });
});

/**
 * Résultats par publicité : numéros reçus, intéressés et inscrits, par publicité d'origine (clic « Envoyer un
 * message » ou formulaire Lead Ads) ; sans publicité, par origine.
 */
adminCallRoutes.get("/stats", validate({ query: z.object({ compte: z.string().trim().max(40).optional() }) }), async (req, res) => {
  const compte = typeof req.query.compte === "string" && req.query.compte ? req.query.compte : null;
  const ids = compte ? await accountIds(compte) : [];
  const filter = compte
    ? Prisma.sql`WHERE c.meta_account_id IN (${Prisma.join(ids)}) OR r.source_page_id = ${compte}`
    : Prisma.empty;
  const rows = await prisma.$queryRaw<{ ad: string | null; source: string; total: bigint; interested: bigint; registered: bigint; firstAt: Date; lastAt: Date }[]>`
    SELECT COALESCE(c.source_ad_title, c.source_ad_id, r.source_ad) AS ad,
           CASE WHEN COALESCE(c.source_ad_title, c.source_ad_id, r.source_ad) IS NULL THEN l.source ELSE '' END AS source,
           COUNT(*)::bigint AS total,
           COUNT(*) FILTER (WHERE l.status = 'interesse')::bigint AS interested,
           COUNT(*) FILTER (WHERE l.status = 'inscrit' OR r.status = 'inscrit')::bigint AS registered,
           MIN(l.created_at) AS "firstAt",
           MAX(l.created_at) AS "lastAt"
    FROM call_leads l
    LEFT JOIN conversations c ON c.id = l.conversation_id
    LEFT JOIN registrations r ON r.id = l.registration_id
    ${filter}
    GROUP BY 1, 2
    ORDER BY total DESC, "lastAt" DESC
    LIMIT 100`;
  res.json({
    rows: rows.map((row) => ({ ...row, total: Number(row.total), interested: Number(row.interested), registered: Number(row.registered) })),
    sources: SOURCE_LABEL,
  });
});

/** Export Excel (CSV, séparateur « ; », UTF-8 avec BOM) de la liste filtrée. */
adminCallRoutes.get("/export.csv", validate({ query: listQuery }), async (req, res) => {
  const query = req.valid.query as z.infer<typeof listQuery>;
  const rows = await prisma.callLead.findMany({ where: await whereFor(query, req.user!.id), select: leadSelect, orderBy: { createdAt: "desc" }, take: 10_000 });
  const cell = (value: unknown) => {
    const text = value instanceof Date ? value.toISOString().replace("T", " ").slice(0, 16) : String(value ?? "");
    // Évite qu'Excel interprète une cellule comme une formule.
    const safe = /^[=+\-@]/.test(text) && !/^\+\d+$/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const header = ["Nom", "Téléphone", "Origine", "Statut", "Rappel", "Intérêt", "Note", "Appels", "Dernier appel", "Responsable", "Ajouté le"];
  const lines = rows.map((r) =>
    [r.name, r.phone, SOURCE_LABEL[r.source] ?? r.source, r.status, r.callbackAt, r.interest, r.note, r.attempts, r.lastCallAt, r.assignee?.name, r.createdAt].map(cell).join(";"),
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="centre-appel-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`﻿${[header.map(cell).join(";"), ...lines].join("\r\n")}`);
});

/** Réponse automatique (textes en 3 langues). */
const langTexts = z.object({ fr: z.string().trim().max(600), en: z.string().trim().max(600), ar: z.string().trim().max(600) }).partial();
const settingsBody = z.object({ autoReply: z.boolean(), ask: langTexts, thanks: langTexts });

adminCallRoutes.get("/settings", async (_req, res) => {
  const row = await prisma.siteSetting.findUnique({ where: { key: "callcenter" } });
  res.json({ settings: await getCallCenterSettings(), saved: row ? JSON.parse(row.value) : null, defaults: DEFAULT_SETTINGS });
});

adminCallRoutes.put("/settings", validate({ body: settingsBody }), async (req, res) => {
  const value = JSON.stringify(req.valid.body);
  await prisma.siteSetting.upsert({ where: { key: "callcenter" }, create: { key: "callcenter", value }, update: { value } });
  res.json({ settings: await getCallCenterSettings() });
});

adminCallRoutes.get("/:id", validate({ params: idParams }, notFound), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const lead = await prisma.callLead.findUnique({
    where: { id },
    select: { ...leadSelect, events: { orderBy: { id: "desc" }, take: 100, select: { id: true, status: true, note: true, createdAt: true, author: { select: { name: true } } } } },
  });
  if (!lead) throw notFound();
  res.json({ lead });
});

const phoneField = z.string().trim().max(40).transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (!phone) ctx.addIssue({ code: "custom", message: "Numéro invalide (8 chiffres en Tunisie, ou +indicatif)" });
  return phone ?? "";
});

const createBody = z.object({
  phone: phoneField,
  name: z.string().trim().max(120).default(""),
  interest: z.string().trim().max(200).default(""),
  note: z.string().trim().max(2000).default(""),
});

adminCallRoutes.post("/", validate({ body: createBody }), async (req, res) => {
  const body = req.valid.body as z.infer<typeof createBody>;
  try {
    const lead = await prisma.callLead.create({
      data: { ...body, source: "manuel", events: { create: { status: "a_appeler", note: body.note || "Ajouté à la main", authorId: req.user!.id } } },
      select: leadSelect,
    });
    res.status(201).json({ lead });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictError("Ce numéro est déjà dans le centre d'appel");
    throw err;
  }
});

const updateBody = z
  .object({
    status: z.enum(STATUSES),
    callbackAt: z.union([z.null(), z.iso.datetime({ offset: true, error: "Date invalide" })]),
    /** Note ajoutée à l'historique (et gardée comme dernière note). */
    note: z.string().trim().max(2000),
    name: z.string().trim().max(120),
    interest: z.string().trim().max(200),
    assigneeId: z.number().int().positive().nullable(),
    /** Un appel vient d'être passé : compte la tentative. */
    called: z.literal(true),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Aucune modification envoyée");

adminCallRoutes.patch("/:id", validate({ params: idParams }, notFound), validate({ body: updateBody }), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const body = req.valid.body as z.infer<typeof updateBody>;
  const current = await prisma.callLead.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw notFound();
  if (body.status === "rappeler" && body.callbackAt === null) throw new ValidationError({ callbackAt: ["Choisissez la date du rappel"] });
  if (body.assigneeId) {
    const ok = await prisma.user.count({ where: { id: body.assigneeId, OR: [{ role: "admin" }, { role: "staff", permissions: { has: "appels" } }] } });
    if (!ok) throw new ValidationError({ assigneeId: ["Ce membre n'a pas accès au centre d'appel"] });
  }
  const statusChanged = body.status && body.status !== current.status;
  const lead = await prisma.callLead.update({
    where: { id },
    data: {
      ...(body.status ? { status: body.status } : {}),
      // Un rappel n'a de sens qu'avec le statut « rappeler ».
      ...(body.callbackAt !== undefined ? { callbackAt: body.callbackAt ? new Date(body.callbackAt) : null } : body.status && body.status !== "rappeler" ? { callbackAt: null } : {}),
      ...(body.note !== undefined && body.note ? { note: body.note } : {}),
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.interest !== undefined ? { interest: body.interest } : {}),
      ...(body.assigneeId !== undefined ? { assigneeId: body.assigneeId } : {}),
      ...(body.called ? { attempts: { increment: 1 }, lastCallAt: new Date() } : {}),
      ...(statusChanged || body.note || body.called
        ? { events: { create: { authorId: req.user!.id, status: statusChanged ? body.status : null, note: [body.called ? "Appel passé" : "", body.note ?? ""].filter(Boolean).join(" · ") } } }
        : {}),
    },
    select: leadSelect,
  });
  res.json({ lead });
});

adminCallRoutes.delete("/:id", validate({ params: idParams }, notFound), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  if (!(await prisma.callLead.count({ where: { id } }))) throw notFound();
  await prisma.callLead.delete({ where: { id } });
  res.status(204).end();
});
