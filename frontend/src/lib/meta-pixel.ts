/** Identifiant de Pixel Meta valide (chiffres uniquement), sinon null : le Pixel n'est alors pas chargé. */
export function metaPixelId(value: unknown): string | null {
  const id = typeof value === "string" ? value.trim() : "";
  return /^\d{8,20}$/.test(id) ? id : null;
}

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[][]; loaded?: boolean; version?: string; push?: unknown };

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

/**
 * Événement standard Meta (Lead, Contact…) ; sans effet si le Pixel n'est pas chargé.
 * `eventId` : le même que celui envoyé par le serveur (Conversions API), Meta ne compte alors qu'un événement.
 */
export function trackMeta(event: string, params?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined" || !window.fbq) return;
  if (eventId) window.fbq("track", event, params ?? {}, { eventID: eventId });
  else window.fbq("track", event, params ?? {});
}

/** Charge le script du Pixel une seule fois (équivalent du code de base fourni par Meta). */
export function loadMetaPixel(id: string) {
  if (window.fbq) return;
  const fbq: Fbq = (...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue!.push(args);
  };
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  fbq("init", id);
}
