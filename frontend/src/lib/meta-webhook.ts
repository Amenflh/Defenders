import { NextResponse, type NextRequest } from "next/server";
import { backendUrl } from "@/lib/api";

/**
 * Relais des webhooks de Meta (Messenger / Instagram / Lead Ads, WhatsApp) vers l'API, qui n'est pas
 * exposée sur Internet. Le corps est transmis octet pour octet avec l'en-tête de signature :
 * c'est l'API qui vérifie que l'appel vient bien de Meta.
 */

async function relay(response: Response) {
  return new NextResponse(await response.text(), {
    status: response.status,
    headers: { "Content-Type": response.headers.get("content-type") ?? "text/plain" },
  });
}

/** Vérification de l'abonnement (hub.mode, hub.verify_token, hub.challenge). */
export async function relayVerification(request: NextRequest, target: string) {
  const res = await fetch(`${backendUrl(target)}${request.nextUrl.search}`, { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
  return res ? relay(res) : new NextResponse(null, { status: 502 });
}

/** Événements signés. Sans réponse de l'API : 502, Meta renverra l'événement plus tard. */
export async function relayEvent(request: NextRequest, target: string) {
  const body = await request.arrayBuffer();
  const res = await fetch(backendUrl(target), {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: {
      "Content-Type": request.headers.get("content-type") ?? "application/json",
      "X-Hub-Signature-256": request.headers.get("x-hub-signature-256") ?? "",
    },
    body,
  }).catch(() => null);
  return res ? relay(res) : new NextResponse(null, { status: 502 });
}
