import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { extractName, extractPhone, guessLanguage, normalizePhone } from "../src/modules/callcenter/phone.js";
import { prisma, useApi, validRegistration } from "./helpers.js";

const { api, adminToken } = useApi();
const PAGE_ID = "100000000000999";

/** Envois vers Facebook simulés : on garde les textes envoyés. */
const sent: { to: string; text: string }[] = [];
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://graph.facebook.com/")) return realFetch(input, init);
    if (url.includes("/me/messages")) {
      const body = JSON.parse(String(init?.body));
      sent.push({ to: body.recipient.id, text: body.message.text });
      return Response.json({ message_id: `m_auto_${sent.length}` });
    }
    return Response.json({ name: "Profil Facebook" });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});

const sign = (payload: unknown) => `sha256=${createHmac("sha256", "test-app-secret").update(JSON.stringify(payload)).digest("hex")}`;
let mid = 0;
function message(psid: string, text: string) {
  const payload = { object: "page", entry: [{ id: PAGE_ID, time: Date.now(), messaging: [{ sender: { id: psid }, recipient: { id: PAGE_ID }, timestamp: Date.now(), message: { mid: `m_in_${++mid}`, text } }] }] };
  return api("/api/webhooks/messenger", { method: "POST", body: payload, headers: { "x-hub-signature-256": sign(payload) } });
}
const conversationOf = (psid: string) => prisma.conversation.findFirstOrThrow({ where: { messengerPsid: psid } });

describe("numéros et noms dans un message", () => {
  it("reconnaît les numéros tunisiens et étrangers", () => {
    assert.equal(extractPhone("mon numéro 22 123 456 merci"), "+21622123456");
    assert.equal(extractPhone("+216 98.765.432"), "+21698765432");
    assert.equal(extractPhone("appelez le 0033 6 12 34 56 78"), "+33612345678");
    assert.equal(extractPhone("رقمي ٢٢١٢٣٤٥٦"), "+21622123456");
    assert.equal(extractPhone("06 12 34 56 78"), "0612345678");
    assert.equal(extractPhone("prix 2026 ? 150 dt"), null);
    assert.equal(normalizePhone("123"), null);
  });

  it("trouve le nom donné par le contact", () => {
    assert.equal(extractName("je m'appelle sami ben ali, 22123456"), "Sami Ben Ali");
    assert.equal(extractName("esmi Amira w hedha raqmi 22123456"), "Amira");
    assert.equal(extractName("Karim Trabelsi 22 123 456"), "Karim Trabelsi");
    assert.equal(extractName("voici mon numéro 22123456"), "");
    assert.equal(guessLanguage("السلام عليكم"), "ar");
    assert.equal(guessLanguage("Hello, how much is the course?"), "en");
    assert.equal(guessLanguage("Bonjour, le prix svp"), "fr");
  });
});

describe("réponse automatique et centre d'appel", () => {
  it("premier message sans numéro : demande du numéro, une seule fois, dans la langue du contact", async () => {
    assert.equal((await message("psid-1", "Bonjour, c'est combien la formation ?")).status, 200);
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /numéro de téléphone/);
    const thread = await prisma.chatMessage.findMany({ where: { conversation: { messengerPsid: "psid-1" } }, orderBy: { id: "asc" } });
    assert.deepEqual(thread.map((m) => [m.sender, m.automatic]), [["client", false], ["admin", true]]);
    // La réponse automatique ne vaut pas lecture : le message reste « non lu » pour l'équipe.
    assert.equal((await conversationOf("psid-1")).adminReadAt, null);
    assert.equal((await conversationOf("psid-1")).needsReply, false);
  });

  it("le contact écrit encore sans numéro : « admin doit répondre », en tête de la boîte", async () => {
    await message("psid-2", "Salut");
    await message("psid-1", "Non je préfère pas, c'est où exactement ?");
    assert.equal(sent.length, 2, "pas de seconde réponse automatique pour psid-1");
    assert.equal((await conversationOf("psid-1")).needsReply, true);
    const inbox = await api("/api/admin/chat", { token: await adminToken() });
    assert.equal(inbox.body.conversations?.[0]?.needsReply ?? inbox.body[0]?.needsReply, true);
  });

  it("numéro donné : contact ajouté au centre d'appel avec son nom, remerciement, plus d'alerte", async () => {
    await message("psid-1", "Ok je m'appelle Sami Ben Ali 22 123 456");
    const lead = await prisma.callLead.findUniqueOrThrow({ where: { phone: "+21622123456" } });
    assert.equal(lead.name, "Sami Ben Ali");
    assert.equal(lead.source, "messenger");
    assert.equal(lead.status, "a_appeler");
    assert.equal((await conversationOf("psid-1")).needsReply, false);
    assert.match(sent.at(-1)!.text, /appelle très bientôt/);
  });

  it("sans nom écrit, le nom du profil Facebook est repris ; la réponse de l'admin retire l'alerte", async () => {
    await message("psid-3", "+33 6 12 34 56 78");
    assert.equal((await prisma.callLead.findUniqueOrThrow({ where: { phone: "+33612345678" } })).name, "Profil Facebook");
    const conversation = await conversationOf("psid-2");
    await message("psid-2", "Et pour les horaires ?");
    assert.equal((await conversationOf("psid-2")).needsReply, true);
    const reply = await api(`/api/admin/chat/${conversation.id}`, { method: "POST", token: await adminToken(), body: { body: "De 9h à 17h." } });
    assert.equal(reply.status, 201);
    assert.equal((await conversationOf("psid-2")).needsReply, false);
  });

  it("réponse automatique désactivée : aucun envoi, la conversation attend l'équipe", async () => {
    const token = await adminToken();
    const saved = await api("/api/admin/appels/settings", { method: "PUT", token, body: { autoReply: false, ask: { fr: "Votre numéro ?" }, thanks: {} } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.settings.ask.fr, "Votre numéro ?");
    assert.match(saved.body.settings.ask.ar, /رقم/);
    const before = sent.length;
    await message("psid-4", "Bonsoir");
    assert.equal(sent.length, before);
    assert.equal((await conversationOf("psid-4")).needsReply, true);
  });

  it("une inscription du site entre au centre d'appel", async () => {
    assert.equal((await api("/api/contact", { method: "POST", body: validRegistration({ phone: "98 111 222" }) })).status, 201);
    const lead = await prisma.callLead.findUniqueOrThrow({ where: { phone: "+21698111222" } });
    assert.equal(lead.source, "site");
    assert.equal(lead.name, "Sami Ben Ali");
    assert.ok(lead.registrationId);
    assert.match(lead.interest, /Pilates/i);
  });
});

describe("centre d'appel dans l'admin", () => {
  it("droit « appels » obligatoire", async () => {
    assert.equal((await api("/api/admin/appels")).status, 401);
    const admin = await adminToken();
    const staff = await api("/api/admin/team", { method: "POST", token: admin, body: { name: "Salma", email: "salma-appels@test.local", password: "Equipe-123", role: "staff", permissions: ["messages"] } });
    assert.equal(staff.status, 201);
    const token = (await api("/api/auth/login", { method: "POST", body: { email: "salma-appels@test.local", password: "Equipe-123" } })).body.token;
    assert.equal((await api("/api/admin/appels", { token })).status, 403);
  });

  it("liste, filtres, appel, rappel, historique, export", async () => {
    const token = await adminToken();
    const list = await api("/api/admin/appels", { token });
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 3);
    assert.equal(list.body.counts.a_appeler, 3);
    assert.equal((await api("/api/admin/appels?q=sami", { token })).body.total, 2);
    assert.equal((await api("/api/admin/appels?source=site", { token })).body.total, 1);
    assert.notEqual((await api("/api/admin/appels?limit=7", { token })).status, 200);

    const id = (await prisma.callLead.findUniqueOrThrow({ where: { phone: "+21622123456" } })).id;
    assert.equal((await api(`/api/admin/appels/${id}`, { method: "PATCH", token, body: { status: "rappeler", callbackAt: null } })).status, 422);
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    const called = await api(`/api/admin/appels/${id}`, { method: "PATCH", token, body: { called: true, status: "rappeler", callbackAt: tomorrow, note: "Rappeler après 18h" } });
    assert.equal(called.status, 200);
    assert.equal(called.body.lead.attempts, 1);
    assert.equal(called.body.lead.note, "Rappeler après 18h");
    const detail = await api(`/api/admin/appels/${id}`, { token });
    assert.equal(detail.body.lead.events[0].status, "rappeler");
    assert.match(detail.body.lead.events[0].note, /Appel passé/);

    // Le contact revient alors qu'il était « pas intéressé » : il repasse « à appeler ».
    await api(`/api/admin/appels/${id}`, { method: "PATCH", token, body: { status: "pas_interesse" } });
    await message("psid-9", "Finalement oui, 22123456");
    assert.equal((await prisma.callLead.findUniqueOrThrow({ where: { id } })).status, "a_appeler");

    const manual = await api("/api/admin/appels", { method: "POST", token, body: { phone: "55 666 777", name: "Walid" } });
    assert.equal(manual.status, 201);
    assert.equal((await api("/api/admin/appels", { method: "POST", token, body: { phone: "+216 55666777" } })).status, 409);
    assert.equal((await api("/api/admin/appels", { method: "POST", token, body: { phone: "12" } })).status, 422);

    const csv = await api("/api/admin/appels/export.csv", { token });
    assert.equal(csv.status, 200);
    assert.match(String(csv.body), /Walid/);
    assert.equal((await api(`/api/admin/appels/${manual.body.lead.id}`, { method: "DELETE", token })).status, 204);
  });

  it("résultats par origine et e-mail du matin (tâche planifiée protégée)", async () => {
    const token = await adminToken();
    const stats = await api("/api/admin/appels/stats", { token });
    assert.equal(stats.status, 200);
    const messenger = stats.body.rows.find((r: { ad: string | null; source: string }) => !r.ad && r.source === "messenger");
    assert.ok(messenger.total >= 1);

    assert.equal((await api("/api/cron/appels")).status, 401);
    assert.equal((await api("/api/cron/appels", { headers: { authorization: "Bearer faux" } })).status, 401);
    const run = await api("/api/cron/appels", { headers: { authorization: "Bearer test-cron-secret" } });
    assert.equal(run.status, 200);
    assert.ok(run.body.leads >= 1);
    assert.equal(run.body.sent, 0, "aucun e-mail réel pendant les tests");
  });
});
