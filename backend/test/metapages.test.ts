import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma, useApi } from "./helpers.js";

const { api, adminToken } = useApi();

const PAGE_A = "111000000000001";
const PAGE_B = "222000000000002";
const IG_A = "178400000000001";

/** Facebook simulé : on garde chaque appel (adresse et jeton utilisé). */
const calls: { path: string; token: string | null; method: string; body: unknown }[] = [];
const realFetch = globalThis.fetch;
/** Jeton de la page B refusé par Meta (code 190 : connexion expirée). */
let pageBExpired = false;
before(() => {
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.hostname !== "graph.facebook.com") return realFetch(input, init);
    const path = url.pathname.replace(/^\/v[\d.]+/, "");
    const token = url.searchParams.get("access_token");
    calls.push({ path, token, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
    if (pageBExpired && token === "token-page-b") return Response.json({ error: { message: "Session expired", code: 190 } }, { status: 400 });
    if (path === "/oauth/access_token") return Response.json({ access_token: url.searchParams.get("code") ? "short-user-token" : "long-user-token" });
    if (path === "/me/accounts") {
      if (token?.startsWith("page-token-direct")) return Response.json({ error: { message: "page token", code: 100 } }, { status: 400 });
      return Response.json({
        data: [
          { id: PAGE_A, name: "Defenders Fitness", access_token: "token-page-a", picture: { data: { url: "https://x/a.jpg" } }, instagram_business_account: { id: IG_A, username: "defenders_fitness" } },
          { id: PAGE_B, name: "Tunisian Security Academy", access_token: "token-page-b" },
        ],
      });
    }
    if (path === "/me") return Response.json({ id: "333000000000003", name: "Page directe" });
    if (path.endsWith("/subscribed_apps")) return Response.json({ success: true });
    if (path === "/me/messages") return Response.json({ message_id: `m_out_${calls.length}` });
    if (path.endsWith("/feed")) return Response.json({ id: `${PAGE_B}_999` });
    return Response.json({ name: "Contact Test" });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});

const sign = (payload: unknown) => `sha256=${createHmac("sha256", "test-app-secret").update(JSON.stringify(payload)).digest("hex")}`;
let mid = 0;
function webhook(object: "page" | "instagram", accountId: string, contactId: string, text: string) {
  const payload = { object, entry: [{ id: accountId, time: Date.now(), messaging: [{ sender: { id: contactId }, recipient: { id: accountId }, timestamp: Date.now(), message: { mid: `m_pages_${++mid}`, text } }] }] };
  return api("/api/webhooks/messenger", { method: "POST", body: payload, headers: { "x-hub-signature-256": sign(payload) } });
}

describe("plusieurs pages Facebook et comptes Instagram", () => {
  it("réservé au droit « paramètres » ; la liste des noms est ouverte à l'équipe des messages", async () => {
    assert.equal((await api("/api/admin/meta/pages")).status, 401);
    const admin = await adminToken();
    await api("/api/admin/team", { method: "POST", token: admin, body: { name: "Lina", email: "lina-pages@test.local", password: "Equipe-123", role: "staff", permissions: ["messages"] } });
    const token = (await api("/api/auth/login", { method: "POST", body: { email: "lina-pages@test.local", password: "Equipe-123" } })).body.token;
    assert.equal((await api("/api/admin/meta/pages", { token })).status, 403);
    assert.equal((await api("/api/admin/meta/pages/accounts", { token })).status, 200);
  });

  it("« Connecter avec Facebook » : code → jeton longue durée → toutes les pages, aucune cochée", async () => {
    const token = await adminToken();
    const res = await api("/api/admin/meta/pages/oauth", { method: "POST", token, body: { code: "code-from-facebook", redirectUri: "http://localhost:3001/admin/pages-meta/retour" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.found, 2);
    assert.ok(calls.some((c) => c.path === "/me/accounts" && c.token === "long-user-token"));

    const list = await api("/api/admin/meta/pages", { token });
    assert.equal(list.body.pages.length, 2);
    assert.equal(list.body.appId, "123456789");
    assert.ok(list.body.pages.every((p: { enabled: boolean }) => !p.enabled));
    assert.equal(JSON.stringify(list.body).includes("token-page"), false, "jetons jamais renvoyés");
    const stored = await prisma.metaPage.findUniqueOrThrow({ where: { pageId: PAGE_A } });
    assert.notEqual(stored.accessToken, "token-page-a", "jeton chiffré en base");
    assert.equal(stored.instagramUsername, "defenders_fitness");
  });

  it("jeton de page collé : la page elle-même est ajoutée", async () => {
    const res = await api("/api/admin/meta/pages/token", { method: "POST", token: await adminToken(), body: { token: "page-token-direct-0123456789" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.found, 1);
  });

  it("cocher une page l'abonne aux messages et formulaires avec son propre jeton", async () => {
    const token = await adminToken();
    for (const pageId of [PAGE_A, PAGE_B]) {
      const { id } = await prisma.metaPage.findUniqueOrThrow({ where: { pageId } });
      const res = await api(`/api/admin/meta/pages/${id}`, { method: "PATCH", token, body: { enabled: true } });
      assert.equal(res.status, 200);
      assert.equal(res.body.page.subscribed, true);
    }
    const sub = calls.find((c) => c.path === `/${PAGE_B}/subscribed_apps` && c.method === "POST");
    assert.equal(sub?.token, "token-page-b");
    assert.equal((await api("/api/admin/meta/pages/accounts", { token })).body.pages.length, 2);
  });

  it("chaque message garde sa page et la réponse automatique part de la même page (Messenger et Instagram)", async () => {
    await webhook("page", PAGE_B, "psid-b-1", "Bonjour, les tarifs ?");
    const convB = await prisma.conversation.findFirstOrThrow({ where: { messengerPsid: "psid-b-1" } });
    assert.equal(convB.metaAccountId, PAGE_B);
    assert.equal(calls.filter((c) => c.path === "/me/messages").at(-1)?.token, "token-page-b");

    await webhook("instagram", IG_A, "igsid-1", "Salut");
    const convIg = await prisma.conversation.findFirstOrThrow({ where: { messengerPsid: "igsid-1" } });
    assert.equal(convIg.metaAccountId, IG_A);
    assert.equal(calls.filter((c) => c.path === "/me/messages").at(-1)?.token, "token-page-a", "Instagram répond avec le jeton de sa page");

    // Réponse de l'équipe : même page.
    const reply = await api(`/api/admin/chat/${convB.id}`, { method: "POST", token: await adminToken(), body: { body: "450 DT." } });
    assert.equal(reply.status, 201);
    assert.equal(calls.filter((c) => c.path === "/me/messages").at(-1)?.token, "token-page-b");

    const inbox = await api("/api/admin/chat", { token: await adminToken() });
    const fromB = inbox.body.conversations.find((c: { id: number }) => c.id === convB.id);
    assert.equal(fromB.messenger.accountId, PAGE_B);
  });

  it("publication d'une formation sur la page choisie ; page inconnue refusée", async () => {
    const token = await adminToken();
    const formation = await prisma.formation.findFirstOrThrow({ where: { status: "published" } });
    const ok = await api(`/api/admin/meta/formations/${formation.id}/publish`, { method: "POST", token, body: { pageId: PAGE_B } });
    assert.equal(ok.status, 201);
    const feed = calls.find((c) => c.path === `/${PAGE_B}/feed`);
    assert.equal(feed?.token, "token-page-b");
    const unknown = await api(`/api/admin/meta/formations/${formation.id}/publish`, { method: "POST", token, body: { pageId: "999999" } });
    assert.equal(unknown.status, 404);
  });

  it("centre d'appel et résultats par publicité filtrés par page (Instagram compté avec sa page)", async () => {
    const token = await adminToken();
    assert.equal((await webhook("page", PAGE_B, "contact-num-b", "Mon numéro 22 333 444")).status, 200);
    assert.equal((await webhook("instagram", IG_A, "contact-num-a", "Appelez-moi au 98 765 432")).status, 200);
    const phones = async (compte: string) =>
      (await api(`/api/admin/appels?compte=${compte}`, { token })).body.leads.map((l: { phone: string }) => l.phone);
    assert.deepEqual(await phones(PAGE_B), ["+21622333444"]);
    assert.deepEqual(await phones(PAGE_A), ["+21698765432"], "le compte Instagram relié compte pour sa page");
    const total = (rows: { total: number }[]) => rows.reduce((n, r) => n + r.total, 0);
    assert.equal(total((await api(`/api/admin/appels/stats?compte=${PAGE_B}`, { token })).body.rows), 1);
    assert.ok(total((await api("/api/admin/appels/stats", { token })).body.rows) >= 2);
  });

  it("connexion expirée : signalée chaque matin, comptée dans le menu, effacée quand la page répond", async () => {
    const token = await adminToken();
    const cron = () => api("/api/cron/appels", { headers: { authorization: "Bearer test-cron-secret" } });
    pageBExpired = true;
    assert.equal((await cron()).body.expiredPages, 1);
    assert.match((await prisma.metaPage.findUniqueOrThrow({ where: { pageId: PAGE_B } })).lastError, /Connexion expirée/);
    assert.equal((await api("/api/admin/meta/pages/accounts", { token })).body.broken, 1);
    pageBExpired = false;
    assert.equal((await cron()).body.expiredPages, 0);
    assert.equal((await prisma.metaPage.findUniqueOrThrow({ where: { pageId: PAGE_B } })).lastError, "");
  });

  it("retirer une page", async () => {
    const token = await adminToken();
    const { id } = await prisma.metaPage.findUniqueOrThrow({ where: { pageId: PAGE_B } });
    assert.equal((await api(`/api/admin/meta/pages/${id}`, { method: "DELETE", token })).status, 204);
    assert.equal((await api(`/api/admin/meta/pages/${id}`, { method: "DELETE", token })).status, 404);
  });
});
