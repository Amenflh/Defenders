import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { resetPageAccessCache } from "../src/modules/meta/graph.js";
import { mapLead } from "../src/modules/meta/leads.service.js";
import { hashedUserData, normalizePhone } from "../src/modules/meta/capi.js";
import { summarizeInsights } from "../src/modules/meta/meta.routes.js";
import { describeWhatsapp } from "../src/modules/whatsapp/whatsapp.service.js";
import { prisma, useApi } from "./helpers.js";

const { api, adminToken } = useApi();

const PAGE_ID = "100000000000999";
const IGSID = "17840000000000001";
const WA_ID = "21620111222";
const PIXEL = "123456789012345";
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** Appels sortants vers l'API Graph, simulés : Meta n'est jamais contacté pendant les tests. */
const calls: { url: URL; body: any }[] = [];
const realFetch = globalThis.fetch;

before(() => {
  resetPageAccessCache();
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const raw = String(input instanceof Request ? input.url : input);
    if (!raw.startsWith("https://graph.facebook.com/")) return realFetch(input, init);
    const url = new URL(raw);
    const path = url.pathname.replace(/^\/v[\d.]+/, "");
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    // Jeton d'utilisateur système : Meta donne le jeton de la page.
    if (path === "/me/accounts") return Response.json({ data: [{ id: PAGE_ID, access_token: "page-token-from-system-user" }] });
    if (path === "/me/messages") return Response.json({ recipient_id: IGSID, message_id: `m_ig_${calls.length}` });
    if (path === `/${IGSID}`) return Response.json({ username: "sami.fit", id: IGSID });
    if (path === "/lead_42") {
      return Response.json({
        id: "lead_42",
        created_time: "2026-11-30T09:15:00+0000",
        ad_name: "Pilates – leads",
        campaign_name: "Novembre",
        field_data: [
          { name: "full_name", values: ["Leila Trabelsi"] },
          { name: "email", values: ["leila@example.com"] },
          { name: "phone_number", values: ["+21698111222"] },
          { name: "quelle_formation_vous_intéresse_?", values: ["Pilates"] },
        ],
      });
    }
    if (path === "/1098765/messages") return Response.json({ messages: [{ id: `wamid.sent.${calls.length}` }] });
    if (path === `/${PIXEL}/events`) return Response.json({ events_received: 1 });
    if (path === "/act_123456") return Response.json({ name: "Defenders Ads", currency: "TND" });
    if (path === "/act_123456/insights") {
      return Response.json({
        data: [
          { campaign_id: "c1", campaign_name: "Leads Pilates", spend: "120.50", impressions: "10000", clicks: "300", actions: [{ action_type: "lead", value: "10" }] },
          { campaign_id: "c2", campaign_name: "Messages", spend: "60", impressions: "5000", clicks: "100", actions: [{ action_type: "onsite_conversion.messaging_conversation_started_7d", value: "12" }] },
        ],
      });
    }
    if (path === `/${PAGE_ID}/feed`) return Response.json({ id: `${PAGE_ID}_777` });
    return Response.json({ error: { message: "inconnu", code: 100 } }, { status: 400 });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});

const sign = (payload: unknown) => `sha256=${createHmac("sha256", "test-app-secret").update(JSON.stringify(payload)).digest("hex")}`;
const post = (path: string, payload: unknown) => api(path, { method: "POST", body: payload, headers: { "x-hub-signature-256": sign(payload) } });
const lastCall = (path: string) => [...calls].reverse().find((c) => c.url.pathname.endsWith(path));

async function waitFor<T>(check: () => T | undefined, ms = 3000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() > end) throw new Error("délai dépassé");
    await new Promise((r) => setTimeout(r, 25));
  }
}

describe("Instagram Direct dans la messagerie", () => {
  it("un message Instagram crée une conversation Instagram, la réponse part par la page", async () => {
    const payload = { object: "instagram", entry: [{ id: "17841400000000000", time: Date.now(), messaging: [{ sender: { id: IGSID }, recipient: { id: "17841400000000000" }, timestamp: Date.now(), message: { mid: "ig_in_1", text: "Salam, la formation est où ?" } }] }] };
    assert.equal((await post("/api/webhooks/messenger", payload)).status, 200);

    const admin = await adminToken();
    const [conversation] = (await api("/api/admin/chat", { token: admin })).body.conversations;
    assert.equal(conversation.channel, "instagram");
    assert.equal(conversation.user.name, "@sami.fit", "nom d'utilisateur Instagram à défaut de nom");
    assert.ok(conversation.messenger.replyUntil);

    const reply = await api(`/api/admin/chat/${conversation.id}`, { method: "POST", token: admin, body: { body: "À Tunis, centre urbain nord." } });
    assert.equal(reply.status, 201);
    const sent = lastCall("/me/messages")!;
    assert.deepEqual(sent.body, { recipient: { id: IGSID }, message: { text: "À Tunis, centre urbain nord." } });
    assert.equal(sent.url.searchParams.get("access_token"), "page-token-from-system-user", "jeton de la page obtenu avec le jeton système");
  });
});

describe("Lead Ads : formulaires des publicités dans les demandes", () => {
  it("un formulaire rempli devient une demande « Facebook », une seule fois", async () => {
    const payload = { object: "page", entry: [{ id: PAGE_ID, time: Date.now(), changes: [{ field: "leadgen", value: { leadgen_id: "lead_42", form_id: "f1", page_id: PAGE_ID } }] }] };
    assert.equal((await post("/api/webhooks/messenger", payload)).status, 200);
    assert.equal((await post("/api/webhooks/messenger", payload)).status, 200);
    assert.equal(await prisma.registration.count({ where: { externalId: "lead_42" } }), 1);

    const list = await api("/api/admin/contacts", { token: await adminToken() });
    const lead = list.body.contacts.find((c: { source: string }) => c.source === "facebook");
    assert.ok(lead, "visible dans les demandes de l'admin");
    assert.equal(lead.firstName, "Leila");
    assert.equal(lead.lastName, "Trabelsi");
    assert.equal(lead.email, "leila@example.com");
    assert.equal(lead.profile, "demande-info");
    assert.equal(lead.sourceAd, "Novembre · Pilates – leads");
    assert.match(lead.message, /quelle formation vous intéresse \? : Pilates/);
    assert.equal(lead.externalId, undefined, "identifiant Meta non exposé");
  });

  it("formulaire sans prénom ni e-mail : valeurs par défaut lisibles", () => {
    const data = mapLead({ id: "x", field_data: [{ name: "phone_number", values: ["20111222"] }] });
    assert.equal(data.firstName, "Prospect");
    assert.equal(data.email, "");
    assert.equal(data.phone, "20111222");
  });
});

describe("WhatsApp dans la messagerie", () => {
  const waPayload = (id: string, text: string) => ({
    object: "whatsapp_business_account",
    entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", contacts: [{ wa_id: WA_ID, profile: { name: "Karim" } }], messages: [{ from: WA_ID, id, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text } }] } }] }],
  });

  it("vérification et signature du webhook", async () => {
    const ok = await api("/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=777");
    assert.equal(ok.status, 200);
    assert.equal(ok.body, 777);
    assert.equal((await api("/api/webhooks/whatsapp", { method: "POST", body: waPayload("w0", "x") })).status, 401);
  });

  it("un message WhatsApp crée une conversation, la réponse part sur WhatsApp", async () => {
    assert.equal((await post("/api/webhooks/whatsapp", waPayload("wamid.in.1", "Bonjour, vous avez des places ?"))).status, 200);
    await post("/api/webhooks/whatsapp", waPayload("wamid.in.1", "Bonjour, vous avez des places ?"));
    assert.equal(await prisma.chatMessage.count({ where: { externalId: "wamid.in.1" } }), 1, "doublon ignoré");

    const admin = await adminToken();
    const conversation = (await api("/api/admin/chat", { token: admin })).body.conversations.find((c: { channel: string }) => c.channel === "whatsapp");
    assert.equal(conversation.user.name, "Karim");
    assert.equal(conversation.user.phone, `+${WA_ID}`);

    const reply = await api(`/api/admin/chat/${conversation.id}`, { method: "POST", token: admin, body: { body: "Oui, session le 15." } });
    assert.equal(reply.status, 201);
    const sent = lastCall("/1098765/messages")!;
    assert.equal(sent.url.searchParams.get("access_token"), "test-wa-token");
    assert.deepEqual(sent.body, { messaging_product: "whatsapp", recipient_type: "individual", to: WA_ID, type: "text", text: { body: "Oui, session le 15.", preview_url: true } });
  });

  it("description des pièces jointes et de la position", () => {
    assert.equal(describeWhatsapp({ type: "image", image: { caption: "Mon diplôme" } }), "📎 Image\nMon diplôme");
    assert.equal(describeWhatsapp({ type: "location", location: { latitude: 36.8, longitude: 10.18 } }), "📎 Position : https://maps.google.com/?q=36.8,10.18");
    assert.equal(describeWhatsapp({ type: "reaction" }), "");
  });
});

describe("Conversions API", () => {
  it("données personnelles hachées, téléphone tunisien au format international", () => {
    assert.equal(normalizePhone("+216 20 111 222"), "21620111222");
    assert.equal(normalizePhone("20 111 222"), "21620111222");
    const data = hashedUserData({ email: " Sami@Example.com ", phone: "20111222", firstName: "Sami" });
    assert.deepEqual(data.em, [sha("sami@example.com")]);
    assert.deepEqual(data.ph, [sha("21620111222")]);
    assert.deepEqual(data.country, [sha("tn")]);
  });

  it("une demande du site envoie « Lead » à Meta avec l'identifiant d'événement du Pixel", async () => {
    const site = await prisma.siteSetting.findUnique({ where: { key: "site" } });
    const previous = site?.value ?? "{}";
    await prisma.siteSetting.upsert({ where: { key: "site" }, create: { key: "site", value: JSON.stringify({ metaPixelId: PIXEL }) }, update: { value: JSON.stringify({ ...JSON.parse(previous), metaPixelId: PIXEL }) } });
    try {
      const res = await api("/api/contact", {
        method: "POST",
        body: {
          firstName: "Nour",
          lastName: "Haddad",
          email: "nour@example.com",
          phone: "+216 22 333 444",
          profile: "demande-info",
          trainings: [],
          message: "Je voudrais des informations.",
          consent: true,
          meta: { eventId: "evt-123", fbp: "fb.1.1700000000.111", userAgent: "Mozilla/5.0 test", url: "https://defenders.tn/contact" },
        },
      });
      assert.equal(res.status, 201);
      const sent = await waitFor(() => lastCall(`/${PIXEL}/events`));
      assert.equal(sent.url.searchParams.get("access_token"), "test-capi-token");
      const [event] = sent.body.data;
      assert.equal(event.event_name, "Lead");
      assert.equal(event.event_id, "evt-123");
      assert.equal(event.action_source, "website");
      assert.equal(event.event_source_url, "https://defenders.tn/contact");
      assert.deepEqual(event.user_data.em, [sha("nour@example.com")]);
      assert.equal(event.user_data.fbp, "fb.1.1700000000.111");
      assert.equal(event.user_data.client_user_agent, "Mozilla/5.0 test");
      assert.ok(!JSON.stringify(sent.body).includes("nour@example.com"), "jamais l'e-mail en clair");
    } finally {
      await prisma.siteSetting.update({ where: { key: "site" }, data: { value: previous } });
    }
  });
});

describe("admin Meta : état, statistiques des campagnes, publication", () => {
  it("état des connexions, sans aucune valeur secrète", async () => {
    const res = await api("/api/admin/meta/status", { token: await adminToken() });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { messenger: true, whatsapp: true, conversionsApi: true, capiTestMode: false, adsInsights: true });
    assert.equal((await api("/api/admin/meta/status")).status, 401);
  });

  it("statistiques des campagnes : dépense, prospects, messages, coût par résultat", async () => {
    const res = await api("/api/admin/meta/insights?days=30", { token: await adminToken() });
    assert.equal(res.status, 200);
    assert.equal(res.body.currency, "TND");
    assert.equal(res.body.campaigns[0].name, "Leads Pilates");
    assert.equal(res.body.campaigns[0].leads, 10);
    assert.equal(res.body.campaigns[1].messages, 12);
    assert.equal(res.body.total.spend, 180.5);
    assert.equal(res.body.total.costPerResult, 180.5 / 22);
    assert.equal(lastCall("/act_123456/insights")!.url.searchParams.get("date_preset"), "last_30d");
    assert.equal((await api("/api/admin/meta/insights?days=12", { token: await adminToken() })).status, 400);
  });

  it("campagne sans résultat : coût par résultat absent", () => {
    const { campaigns } = summarizeInsights([{ campaign_name: "Notoriété", spend: "10" }]);
    assert.equal(campaigns[0].costPerResult, null);
  });

  it("publication d'une formation sur la page Facebook, avec le lien de sa fiche", async () => {
    const formation = await prisma.formation.findFirstOrThrow({ where: { status: "published" } });
    const res = await api(`/api/admin/meta/formations/${formation.id}/publish`, { method: "POST", token: await adminToken(), body: {} });
    assert.equal(res.status, 201);
    assert.equal(res.body.url, `https://www.facebook.com/${PAGE_ID}_777`);
    const sent = lastCall(`/${PAGE_ID}/feed`)!;
    assert.match(sent.body.link, new RegExp(`/(fitness-academy|tunisian-security-academy)/formations/${formation.slug}$`));
    assert.ok(sent.body.message.startsWith(formation.name));

    const custom = await api(`/api/admin/meta/formations/${formation.id}/publish`, { method: "POST", token: await adminToken(), body: { message: "Nouvelle session !" } });
    assert.equal(custom.status, 201);
    assert.equal(lastCall(`/${PAGE_ID}/feed`)!.body.message, "Nouvelle session !");
    assert.equal((await api("/api/admin/meta/formations/999999/publish", { method: "POST", token: await adminToken(), body: {} })).status, 404);
  });
});
