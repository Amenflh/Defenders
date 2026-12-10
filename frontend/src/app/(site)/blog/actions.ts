"use server";

import { backendUrl } from "@/lib/api";
import { clientIpHeaders } from "@/lib/session";

/**
 * Lecture d'un article (statistiques de l'admin). Appel direct à l'API : passer par apiFetch viderait le cache
 * public à chaque visite. Limité par IP côté API.
 */
export async function countBlogViewAction(slug: string): Promise<void> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60) return;
  await fetch(backendUrl(`/api/blog/${slug}/view`), { method: "POST", cache: "no-store", headers: await clientIpHeaders(), signal: AbortSignal.timeout(4000) }).catch(() => undefined);
}
