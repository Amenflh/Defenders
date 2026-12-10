import { config } from "../../config.js";
import { HttpError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { open } from "../../lib/secret-box.js";

/**
 * Client de l'API Graph de Meta, partagé par Messenger, Instagram, WhatsApp, Lead Ads,
 * la Conversions API, la publication sur la page et les statistiques des publicités.
 */

export class GraphError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
    readonly subcode?: number,
  ) {
    super(message);
  }
}

type GraphErrorBody = { error?: { message?: string; code?: number; error_subcode?: number } };

/** Appel Graph authentifié par `token` ; lève GraphError (jamais le jeton dans le message ni dans les logs). */
export async function graphRequest<T>(path: string, token: string, init: RequestInit = {}, label = "meta"): Promise<T> {
  const url = new URL(`${config.messenger.graphUrl}${path}`);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const data = (await res.json().catch(() => ({}))) as T & GraphErrorBody;
  if (!res.ok || data.error) {
    const { message = `HTTP ${res.status}`, code, error_subcode: subcode } = data.error ?? {};
    console.error(`[${label}] erreur Graph`, { path: path.split("?")[0], code, subcode, message });
    if (code === 190) await markExpired(token);
    throw new GraphError(message, res.status, code, subcode);
  }
  return data;
}

// ---------------------------------------------------------------- Jeton de la page

let cachedPage: { token: string; id: string | null; expires: number } | null = null;

/**
 * Jeton de la page. MESSENGER_PAGE_ACCESS_TOKEN peut être soit un jeton de page, soit celui d'un
 * utilisateur système (Business Manager, sans expiration) : dans ce cas le jeton de la page est
 * demandé à Meta (/me/accounts) puis gardé une heure.
 */
export async function pageAccess(): Promise<{ token: string; id: string | null }> {
  const configured = config.messenger.pageAccessToken;
  if (cachedPage && cachedPage.expires > Date.now()) return cachedPage;
  const keep = (token: string, id: string | null) => (cachedPage = { token, id: id || null, expires: Date.now() + 60 * 60 * 1000 });
  try {
    const accounts = await graphRequest<{ data?: { id: string; access_token?: string }[] }>("/me/accounts?fields=id,access_token&limit=100", configured, {}, "page");
    const pages = (accounts.data ?? []).filter((p) => p.access_token);
    const page = pages.find((p) => p.id === config.messenger.pageId) ?? (config.messenger.pageId ? undefined : pages[0]);
    return page?.access_token ? keep(page.access_token, page.id) : keep(configured, config.messenger.pageId);
  } catch (err) {
    // Jeton de page : Meta refuse /me/accounts (une page n'a pas de pages), on l'utilise tel quel.
    // Panne réseau : rien n'est gardé, on réessaiera au prochain appel.
    if (err instanceof GraphError) return keep(configured, config.messenger.pageId);
    return { token: configured, id: config.messenger.pageId || null };
  }
}

// ---------------------------------------------------------------- Plusieurs pages

/** Message d'une page dont Meta refuse le jeton (mot de passe changé, droits retirés, jeton expiré). */
export const EXPIRED_PAGE = "Connexion expirée : reconnectez cette page avec « Se connecter avec Facebook » ou un nouveau jeton.";

/** Jeton déchiffré → id de la page reliée, pour savoir quelle page signaler quand Meta refuse un jeton. */
const tokenOwner = new Map<string, string>();

async function markExpired(token: string): Promise<void> {
  const pageId = tokenOwner.get(token);
  if (!pageId) return;
  await prisma.metaPage.updateMany({ where: { pageId }, data: { lastError: EXPIRED_PAGE } }).catch(() => undefined);
}

/**
 * Vérifie chaque matin le jeton de chaque page utilisée : renvoie les pages dont Meta refuse le jeton.
 * Une page qui répond de nouveau perd le message « connexion expirée ».
 */
export async function checkPageTokens(): Promise<{ name: string }[]> {
  const pages = await prisma.metaPage.findMany({ where: { enabled: true }, select: { pageId: true, name: true, accessToken: true, lastError: true } });
  const broken: { name: string }[] = [];
  for (const page of pages) {
    const token = open(page.accessToken);
    if (!token) {
      broken.push({ name: page.name });
      await prisma.metaPage.update({ where: { pageId: page.pageId }, data: { lastError: EXPIRED_PAGE } });
      continue;
    }
    tokenOwner.set(token, page.pageId);
    try {
      await graphRequest("/me?fields=id", token, {}, "pages");
      if (page.lastError === EXPIRED_PAGE) await prisma.metaPage.update({ where: { pageId: page.pageId }, data: { lastError: "" } });
    } catch (err) {
      if (err instanceof GraphError && err.code === 190) broken.push({ name: page.name });
    }
  }
  return broken;
}

/**
 * Jeton d'un compte Meta : page Facebook (id de page) ou compte Instagram relié (id Instagram), parmi les pages
 * reliées dans l'admin. Compte inconnu ou absent : la page des variables d'environnement, sinon la première page reliée.
 */
export async function accessFor(accountId?: string | null): Promise<{ token: string; id: string | null }> {
  const fromDb = async (where: object) => {
    const page = await prisma.metaPage.findFirst({ where: { enabled: true, ...where }, orderBy: { id: "asc" } });
    const token = page ? open(page.accessToken) : null;
    if (page && token) tokenOwner.set(token, page.pageId);
    return page && token ? { token, id: page.pageId } : null;
  };
  if (accountId) {
    const page = await fromDb({ OR: [{ pageId: accountId }, { instagramId: accountId }] });
    if (page) return page;
  }
  if (config.messenger.pageAccessToken) return pageAccess();
  const first = await fromDb({});
  if (first) return first;
  throw new HttpError(503, "Aucune page Facebook n'est reliée au site.");
}

/** Au moins une page reliée (variables d'environnement ou admin). */
export async function metaPagesReady(): Promise<boolean> {
  return Boolean(config.messenger.pageAccessToken) || (await prisma.metaPage.count({ where: { enabled: true } })) > 0;
}

/** Pour les tests : oublie le jeton de page gardé en mémoire. */
export function resetPageAccessCache(): void {
  cachedPage = null;
}
