import { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { BadRequestError, HttpError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { open, seal } from "../../lib/secret-box.js";
import { requirePermission } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { EXPIRED_PAGE, GraphError, graphRequest } from "./graph.js";

/**
 * /api/admin/meta/pages — pages Facebook (et comptes Instagram reliés) utilisées par le site : connexion avec
 * Facebook (ou un jeton collé), choix des pages, abonnement aux messages et aux formulaires (Lead Ads).
 * Les jetons restent chiffrés en base et ne sont jamais renvoyés.
 */
export const adminMetaPagesRoutes = Router();

/** Événements reçus de chaque page : messages, clics, échos, origine publicitaire, formulaires de publicités. */
const SUBSCRIBED_FIELDS = "messages,messaging_postbacks,message_echoes,messaging_referrals,leadgen";

const publicPage = {
  id: true,
  pageId: true,
  name: true,
  pictureUrl: true,
  instagramId: true,
  instagramUsername: true,
  enabled: true,
  subscribed: true,
  lastError: true,
} as const;

/** Liste courte (noms) pour les filtres et choix de page : toute l'équipe qui voit les messages ou publie. */
adminMetaPagesRoutes.get("/accounts", requirePermission("messages", "appels", "contenu", "statistiques", "parametres"), async (_req, res) => {
  const [pages, broken] = await Promise.all([
    prisma.metaPage.findMany({
      where: { enabled: true },
      select: { pageId: true, name: true, instagramId: true, instagramUsername: true },
      orderBy: { name: "asc" },
    }),
    prisma.metaPage.count({ where: { enabled: true, lastError: EXPIRED_PAGE } }),
  ]);
  // broken : pages à reconnecter (pastille du menu).
  res.json({ pages, broken });
});

adminMetaPagesRoutes.use(requirePermission("parametres"));

adminMetaPagesRoutes.get("/", async (_req, res) => {
  const pages = await prisma.metaPage.findMany({ select: publicPage, orderBy: [{ enabled: "desc" }, { name: "asc" }] });
  res.json({
    pages,
    appId: config.meta.appId,
    /** Une page est déjà reliée par les variables d'environnement (ancienne méthode, toujours utilisée par défaut). */
    envPage: Boolean(config.messenger.pageAccessToken),
    webhookReady: Boolean(config.messenger.appSecret && config.messenger.verifyToken),
  });
});

type Account = { id: string; name: string; access_token?: string; picture?: { data?: { url?: string } }; instagram_business_account?: { id: string; username?: string } };
const ACCOUNT_FIELDS = "id,name,access_token,picture{url},instagram_business_account{id,username}";

/**
 * Enregistre les pages que le jeton peut gérer (jeton d'utilisateur : toutes ses pages ; jeton de page : cette page).
 * Une page déjà connue garde son choix (cochée ou non) ; son jeton et son compte Instagram sont mis à jour.
 */
async function importPages(token: string): Promise<number> {
  let accounts: Account[];
  try {
    const list = await graphRequest<{ data?: Account[] }>(`/me/accounts?fields=${ACCOUNT_FIELDS}&limit=100`, token, {}, "pages");
    accounts = list.data ?? [];
  } catch (err) {
    if (!(err instanceof GraphError)) throw err;
    // Jeton de page : Meta refuse /me/accounts, mais /me est la page elle-même.
    try {
      const page = await graphRequest<Account>(`/me?fields=id,name,picture{url},instagram_business_account{id,username}`, token, {}, "pages");
      accounts = [{ ...page, access_token: token }];
    } catch {
      throw new HttpError(422, "Jeton refusé par Facebook : il est expiré ou n'a pas accès à une page.");
    }
  }
  const usable = accounts.filter((a) => a.access_token);
  for (const account of usable) {
    const data = {
      name: account.name.slice(0, 200),
      accessToken: seal(account.access_token!),
      pictureUrl: account.picture?.data?.url ?? "",
      instagramId: account.instagram_business_account?.id ?? null,
      instagramUsername: account.instagram_business_account?.username ?? "",
      lastError: "",
    };
    // Un compte Instagram passé d'une page à une autre : l'ancienne page le libère.
    if (data.instagramId) await prisma.metaPage.updateMany({ where: { instagramId: data.instagramId, NOT: { pageId: account.id } }, data: { instagramId: null, instagramUsername: "" } });
    await prisma.metaPage.upsert({ where: { pageId: account.id }, create: { pageId: account.id, ...data }, update: data });
  }
  return usable.length;
}

const oauthBody = z.object({ code: z.string().trim().min(10).max(2000), redirectUri: z.url().max(500) });

/** Retour de « Connecter avec Facebook » : code → jeton d'utilisateur longue durée → pages. */
adminMetaPagesRoutes.post("/oauth", validate({ body: oauthBody }), async (req, res) => {
  if (!config.meta.appId || !config.messenger.appSecret) throw new HttpError(503, "META_APP_ID et MESSENGER_APP_SECRET sont nécessaires pour se connecter avec Facebook.");
  const { code, redirectUri } = req.valid.body as z.infer<typeof oauthBody>;
  const appToken = `${config.meta.appId}|${config.messenger.appSecret}`;
  const params = (values: Record<string, string>) => new URLSearchParams({ client_id: config.meta.appId, client_secret: config.messenger.appSecret, ...values });
  let userToken: string;
  try {
    const short = await graphRequest<{ access_token: string }>(`/oauth/access_token?${params({ redirect_uri: redirectUri, code })}`, appToken, {}, "pages");
    // Jeton longue durée : les jetons de page obtenus avec lui n'expirent pas.
    const long = await graphRequest<{ access_token: string }>(`/oauth/access_token?${params({ grant_type: "fb_exchange_token", fb_exchange_token: short.access_token })}`, appToken, {}, "pages");
    userToken = long.access_token;
  } catch (err) {
    if (err instanceof GraphError) throw new HttpError(422, "Facebook a refusé la connexion. Recommencez (le lien n'est valable qu'une fois).");
    throw err;
  }
  res.json({ found: await importPages(userToken) });
});

const tokenBody = z.object({ token: z.string().trim().min(20).max(1000) });

/** Jeton collé (utilisateur système du Business Manager, ou jeton d'une page). */
adminMetaPagesRoutes.post("/token", validate({ body: tokenBody }), async (req, res) => {
  const { token } = req.valid.body as z.infer<typeof tokenBody>;
  res.json({ found: await importPages(token) });
});

const idParams = z.object({ id: z.coerce.number().int().positive() });
const notFound = () => new NotFoundError("Page introuvable");

/** Cocher / décocher une page : la cocher l'abonne aux messages et formulaires de l'application. */
adminMetaPagesRoutes.patch("/:id", validate({ params: idParams }, notFound), validate({ body: z.object({ enabled: z.boolean() }) }), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const { enabled } = req.valid.body as { enabled: boolean };
  const page = await prisma.metaPage.findUnique({ where: { id } });
  if (!page) throw notFound();
  let subscribed = page.subscribed;
  let lastError = "";
  if (enabled) {
    const token = open(page.accessToken);
    if (!token) throw new BadRequestError("Jeton illisible : reconnectez cette page avec Facebook.");
    try {
      await graphRequest(`/${page.pageId}/subscribed_apps?subscribed_fields=${SUBSCRIBED_FIELDS}`, token, { method: "POST" }, "pages");
      subscribed = true;
    } catch (err) {
      if (!(err instanceof GraphError)) throw err;
      subscribed = false;
      lastError = "Abonnement aux messages refusé par Facebook : vérifiez les droits de l'application sur cette page.";
    }
  }
  const updated = await prisma.metaPage.update({ where: { id }, data: { enabled, subscribed, lastError }, select: publicPage });
  res.json({ page: updated });
});

adminMetaPagesRoutes.delete("/:id", validate({ params: idParams }, notFound), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const page = await prisma.metaPage.findUnique({ where: { id } });
  if (!page) throw notFound();
  const token = open(page.accessToken);
  // Désabonnement au mieux : la page est retirée même si Facebook ne répond pas.
  if (token) await graphRequest(`/${page.pageId}/subscribed_apps`, token, { method: "DELETE" }, "pages").catch(() => undefined);
  await prisma.metaPage.delete({ where: { id } });
  res.status(204).end();
});
