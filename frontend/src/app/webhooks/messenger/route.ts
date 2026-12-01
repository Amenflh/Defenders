import { NextResponse, type NextRequest } from "next/server";
import { backendUrl } from "@/lib/api";

/**
 * /webhooks/messenger — adresse publique à déclarer chez Meta (Messenger → Webhooks) :
 * https://<domaine>/webhooks/messenger
 *
 * Simple relais vers l'API (qui n'est pas exposée sur Internet). Le corps est transmis octet pour octet
 * avec l'en-tête de signature : c'est l'API qui vérifie que l'appel vient bien de Facebook.
 */
const TARGET = "/api/webhooks/messenger";

async function relay(response: Response) {
  return new NextResponse(await response.text(), {
    status: response.status,
    headers: { "Content-Type": response.headers.get("content-type") ?? "text/plain" },
  });
}

/** Vérification de l'abonnement (hub.mode, hub.verify_token, hub.challenge). */
export async function GET(request: NextRequest) {
  const res = await fetch(`${backendUrl(TARGET)}${request.nextUrl.search}`, { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
  return res ? relay(res) : new NextResponse(null, { status: 502 });
}

/** Événements de la page (messages, échos, publicités d'origine). */
export async function POST(request: NextRequest) {
  const body = await request.arrayBuffer();
  const res = await fetch(backendUrl(TARGET), {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: {
      "Content-Type": request.headers.get("content-type") ?? "application/json",
      "X-Hub-Signature-256": request.headers.get("x-hub-signature-256") ?? "",
    },
    body,
  }).catch(() => null);
  // Sans réponse de l'API : 502, Facebook renverra l'événement plus tard.
  return res ? relay(res) : new NextResponse(null, { status: 502 });
}
