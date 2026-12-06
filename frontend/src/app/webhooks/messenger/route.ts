import type { NextRequest } from "next/server";
import { relayEvent, relayVerification } from "@/lib/meta-webhook";

/**
 * /webhooks/messenger — adresse publique à déclarer chez Meta pour la page Facebook (objet « Page » :
 * messages, Lead Ads) et pour Instagram (objet « Instagram » : messages) :
 * https://<domaine>/webhooks/messenger
 */
const TARGET = "/api/webhooks/messenger";

export async function GET(request: NextRequest) {
  return relayVerification(request, TARGET);
}

export async function POST(request: NextRequest) {
  return relayEvent(request, TARGET);
}
