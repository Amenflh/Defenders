import { config } from "../../config.js";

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

/** Pour les tests : oublie le jeton de page gardé en mémoire. */
export function resetPageAccessCache(): void {
  cachedPage = null;
}
