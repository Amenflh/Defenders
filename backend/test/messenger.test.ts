import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma, useApi } from "./helpers.js";

const { api, adminToken } = useApi();

const PSID = "6100000000000001";
const PAGE_ID = "100000000000999";

/** Appels sortants vers l'API Graph, simulés : Facebook n'est jamais contacté pendant les tests. */
const graphCalls: { url: string; body: unknown }[] = [];
let sendCount = 0;
const realFetch = globalThis.fetch;

before(() => {
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://graph.facebook.com/")) return realFetch(input, init);
    graphCalls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.includes("/me/messages")) return Response.json({ recipient_id: PSID, message_id: `m_sent_${++sendCount}` });
    return Response.json({ name: "Sami Ben Ali", id: PSID });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});

const sign = (payload: unknown) => `sha256=${createHmac("sha256", "test-app-secret").update(JSON.stringify(payload)).digest("hex")}`;

function webhook(events: unknown[]) {
  const payload = { object: "page", entry: [{ id: PAGE_ID, time: Date.now(), messaging: events }] };
  return api("/api/webhooks/messenger", { method: "POST", body: payload, headers: { "x-hub-signature-256": sign(payload) } });
}

const incoming = (mid: string, text: string, extra: Record<string, unknown> = {}) => ({
  sender: { id: PSID },
  recipient: { id: PAGE_ID },
  timestamp: Date.now(),
  message: { mid, text },
  ...extra,
});

describe("messagerie reliée à la page Facebook (Messenger)", () => {
  it("vérification du webhook : renvoie le challenge seulement avec le bon jeton", async () => {
    const ok = await api("/api/webhooks/messenger?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=12345");
    assert.equal(ok.status, 200);
    assert.equal(ok.body, 12345);
    const bad = await api("/api/webhooks/messenger?hub.mode=subscribe&hub.verify_token=faux&hub.challenge=12345");
    assert.equal(bad.status, 403);
  });

  it("refuse un événement non signé ou mal signé", async () => {
    const payload = { object: "page", entry: [] };
    assert.equal((await api("/api/webhooks/messenger", { method: "POST", body: payload })).status, 401);
    const forged = await api("/api/webhooks/messenger", { method: "POST", body: payload, headers: { "x-hub-signature-256": `sha256=${"0".repeat(64)}` } });
    assert.equal(forged.status, 401);
  });

  it("un message venu d'une publicité crée une conversation Messenger dans la boîte de l'équipe", async () => {
    const res = await webhook([
      incoming("m_in_1", "Bonjour, c'est combien la formation Pilates ?", {
        referral: { source: "ADS", type: "OPEN_THREAD", ad_id: "120200000000001", ads_context_data: { ad_title: "Formation Pilates – Inscriptions ouvertes" } },
      }),
    ]);
    assert.equal(res.status, 200);

    const inbox = await api("/api/admin/chat", { token: await adminToken() });
    assert.equal(inbox.status, 200);
    const [conversation] = inbox.body.conversations;
    assert.equal(conversation.channel, "messenger");
    assert.equal(conversation.user.name, "Sami Ben Ali", "nom lu sur le profil Facebook");
    assert.equal(conversation.unread, 1);
    assert.equal(conversation.messenger.sourceAdId, "120200000000001");
    assert.equal(conversation.messenger.sourceAdTitle, "Formation Pilates – Inscriptions ouvertes");
    assert.ok(conversation.messenger.replyUntil, "date limite de réponse (24 h)");
  });

  it("ignore un événement renvoyé deux fois par Facebook (même mid)", async () => {
    await webhook([incoming("m_in_1", "Bonjour, c'est combien la formation Pilates ?")]);
    assert.equal(await prisma.chatMessage.count({ where: { externalId: "m_in_1" } }), 1);
  });

  it("la réponse de l'équipe part sur Messenger, et son écho n'est pas dupliqué", async () => {
    const admin = await adminToken();
    const { id } = (await api("/api/admin/chat", { token: admin })).body.conversations[0];

    const reply = await api(`/api/admin/chat/${id}`, { method: "POST", token: admin, body: { body: "Bonjour Sami, la formation coûte 450 DT." } });
    assert.equal(reply.status, 201);
    // Depuis le 10/12/2026 (demande d'Ayoub : « repondre automatique yqolo hot num tlp mteek »), le premier message
    // du contact reçoit d'abord la réponse automatique : la réponse de l'équipe est le dernier envoi.
    const sent = graphCalls.filter((c) => c.url.includes("/me/messages")).at(-1);
    assert.deepEqual(sent?.body, {
      recipient: { id: PSID },
      messaging_type: "RESPONSE",
      message: { text: "Bonjour Sami, la formation coûte 450 DT." },
    });

    // Facebook renvoie l'écho de notre propre message : déjà enregistré, rien de plus.
    await webhook([{ sender: { id: PAGE_ID }, recipient: { id: PSID }, timestamp: Date.now(), message: { mid: `m_sent_${sendCount}`, text: "Bonjour Sami, la formation coûte 450 DT.", is_echo: true } }]);
    const thread = await api(`/api/admin/chat/${id}`, { token: admin });
    assert.deepEqual(
      thread.body.messages.map((m: { sender: string }) => m.sender),
      ["client", "admin", "admin"],
    );
    assert.equal(thread.body.messages[1].automatic, true);
  });

  it("une réponse envoyée depuis Meta Business Suite apparaît dans le fil", async () => {
    await webhook([{ sender: { id: PAGE_ID }, recipient: { id: PSID }, timestamp: Date.now(), message: { mid: "m_bs_1", text: "Envoyé depuis le téléphone", is_echo: true } }]);
    const admin = await adminToken();
    const { id } = (await api("/api/admin/chat", { token: admin })).body.conversations[0];
    const thread = await api(`/api/admin/chat/${id}`, { token: admin });
    assert.equal(thread.body.messages.at(-1).body, "Envoyé depuis le téléphone");
    assert.equal(thread.body.messages.at(-1).sender, "admin");
  });

  it("les pièces jointes sont décrites avec leur lien", async () => {
    await webhook([
      { sender: { id: PSID }, recipient: { id: PAGE_ID }, timestamp: Date.now(), message: { mid: "m_img_1", attachments: [{ type: "image", payload: { url: "https://cdn.example/photo.jpg" } }] } },
    ]);
    const message = await prisma.chatMessage.findUniqueOrThrow({ where: { externalId: "m_img_1" } });
    assert.equal(message.body, "📎 Image : https://cdn.example/photo.jpg");
  });

  it("refuse de répondre plus de 24 h après le dernier message du contact", async () => {
    const conversation = await prisma.conversation.findUniqueOrThrow({ where: { channel_messengerPsid: { channel: "messenger", messengerPsid: PSID } } });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { lastInboundAt: new Date(Date.now() - 25 * 3600 * 1000) } });
    const before = graphCalls.length;
    const res = await api(`/api/admin/chat/${conversation.id}`, { method: "POST", token: await adminToken(), body: { body: "Toujours intéressé ?" } });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /24 h/);
    assert.equal(graphCalls.length, before, "rien n'est envoyé à Facebook");
  });

  it("statistiques des publicités : conversations et réponses par publicité, réservées à l'équipe", async () => {
    assert.equal((await api("/api/admin/chat/ads")).status, 401);
    const res = await api("/api/admin/chat/ads", { token: await adminToken() });
    assert.equal(res.status, 200);
    assert.equal(res.body.messengerConversations, 1);
    assert.equal(res.body.fromAds, 1);
    assert.equal(res.body.ads.length, 1);
    assert.equal(res.body.ads[0].adId, "120200000000001");
    assert.equal(res.body.ads[0].adTitle, "Formation Pilates – Inscriptions ouvertes");
    assert.equal(res.body.ads[0].conversations, 1);
    assert.equal(res.body.ads[0].replied, 1);
  });
});
