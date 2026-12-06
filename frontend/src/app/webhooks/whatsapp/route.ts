import type { NextRequest } from "next/server";
import { relayEvent, relayVerification } from "@/lib/meta-webhook";

/**
 * /webhooks/whatsapp — adresse publique à déclarer chez Meta (WhatsApp → Configuration → Webhook) :
 * https://<domaine>/webhooks/whatsapp
 */
const TARGET = "/api/webhooks/whatsapp";

export async function GET(request: NextRequest) {
  return relayVerification(request, TARGET);
}

export async function POST(request: NextRequest) {
  return relayEvent(request, TARGET);
}
