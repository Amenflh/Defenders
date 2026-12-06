import { cookies, headers } from "next/headers";
import { publicOrigin } from "@/lib/session";

/**
 * Contexte envoyé à l'API avec un formulaire, pour la Conversions API de Meta :
 * identifiant d'événement (le même que celui du Pixel, pour que Meta ne compte l'action qu'une fois),
 * cookies du Pixel (_fbp, _fbc), navigateur et page d'origine. Côté serveur uniquement.
 */
export async function metaContext(path: string) {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const origin = await publicOrigin();
  const referer = h.get("referer") ?? "";
  return {
    eventId: crypto.randomUUID(),
    fbp: jar.get("_fbp")?.value,
    fbc: jar.get("_fbc")?.value,
    userAgent: h.get("user-agent") ?? undefined,
    url: referer.startsWith(origin) ? referer : `${origin}${path}`,
  };
}
