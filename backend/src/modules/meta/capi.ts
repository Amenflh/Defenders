import { createHash } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { runInBackground } from "../../lib/background.js";
import { graphRequest } from "./graph.js";

/**
 * Conversions API : le serveur envoie lui-même à Meta les événements importants (Lead, inscription),
 * en plus du Pixel du navigateur — qui est souvent bloqué (bloqueurs de publicité, iPhone).
 * Même identifiant d'événement que le Pixel : Meta ne les compte qu'une fois.
 * Les données personnelles partent hachées (SHA-256), jamais en clair.
 * Doc : https://developers.facebook.com/docs/marketing-api/conversions-api
 */

/** Contexte transmis par le frontend avec un formulaire : identifiant d'événement et cookies du Pixel. */
const contextSchema = z
  .object({
    eventId: z.string().trim().max(100).optional(),
    fbp: z.string().trim().max(200).optional(),
    fbc: z.string().trim().max(500).optional(),
    userAgent: z.string().trim().max(500).optional(),
    url: z.string().trim().max(1000).optional(),
  })
  .partial();
export type MetaContext = z.infer<typeof contextSchema>;

/** `meta` du corps de la requête (ignoré s'il est mal formé : il ne doit jamais bloquer un formulaire). */
export function metaContextOf(req: Request): MetaContext {
  const parsed = contextSchema.safeParse((req.body as { meta?: unknown } | undefined)?.meta);
  return parsed.success ? parsed.data : {};
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Téléphone au format international sans « + » (numéro tunisien à 8 chiffres : préfixe 216). */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  return digits.length === 8 ? `216${digits}` : digits;
}

type Person = { email?: string; phone?: string; firstName?: string; lastName?: string; city?: string };

export function hashedUserData(person: Person) {
  const clean = (v: string | undefined) => v?.trim().toLowerCase() ?? "";
  const data: Record<string, string[]> = {};
  const put = (key: string, value: string) => {
    if (value) data[key] = [sha256(value)];
  };
  put("em", clean(person.email));
  put("ph", normalizePhone(person.phone ?? ""));
  put("fn", clean(person.firstName));
  put("ln", clean(person.lastName));
  put("ct", clean(person.city).replace(/[^a-zÀ-ɏ؀-ۿ]/g, ""));
  put("country", "tn");
  return data;
}

/** Identifiant du Pixel enregistré dans l'admin (Paramètres → Meta & publicités). */
async function pixelId(): Promise<string | null> {
  const row = await prisma.siteSetting.findUnique({ where: { key: "site" }, select: { value: true } });
  try {
    const id = String((JSON.parse(row?.value ?? "{}") as { metaPixelId?: unknown }).metaPixelId ?? "").trim();
    return /^\d{8,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const capiEnabled = () => Boolean(config.meta.capiToken);

/** Envoie l'événement à Meta ; sans jeton ou sans Pixel, ne fait rien. Ne lève jamais d'erreur. */
export async function sendConversionEvent(eventName: string, person: Person, req: Request, extra: Record<string, unknown> = {}): Promise<void> {
  if (!capiEnabled()) return;
  try {
    const id = await pixelId();
    if (!id) return;
    const context = metaContextOf(req);
    const event = {
      event_name: eventName,
      event_time: Math.floor(Date.now() / 1000),
      ...(context.eventId ? { event_id: context.eventId } : {}),
      action_source: "website",
      ...(context.url ? { event_source_url: context.url } : {}),
      user_data: {
        ...hashedUserData(person),
        ...(req.ip ? { client_ip_address: req.ip } : {}),
        ...(context.userAgent ? { client_user_agent: context.userAgent } : {}),
        ...(context.fbp ? { fbp: context.fbp } : {}),
        ...(context.fbc ? { fbc: context.fbc } : {}),
      },
      ...(Object.keys(extra).length ? { custom_data: extra } : {}),
    };
    await graphRequest(`/${id}/events`, config.meta.capiToken, {
      method: "POST",
      body: JSON.stringify({ data: [event], ...(config.meta.capiTestCode ? { test_event_code: config.meta.capiTestCode } : {}) }),
    }, "capi");
  } catch (err) {
    console.error(`[capi] événement ${eventName} non envoyé`, err instanceof Error ? err.message : err);
  }
}

/** Même chose en arrière-plan : la réponse au visiteur n'attend pas Meta. */
export function trackConversion(eventName: string, person: Person, req: Request, extra?: Record<string, unknown>): void {
  if (capiEnabled()) runInBackground(sendConversionEvent(eventName, person, req, extra));
}
