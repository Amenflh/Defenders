import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ADMIN, useApi } from "./helpers.js";

const { api, adminToken, clientToken } = useApi();

const STAFF = { name: "Salma Conseillère", email: "salma@test.local", password: "Equipe-123" };
const login = (email: string, password: string, audience?: "client" | "team") =>
  api("/api/auth/login", { method: "POST", body: { email, password, ...(audience ? { audience } : {}) } });

describe("comptes de l'équipe et droits", () => {
  let staffId = 0;
  let staffToken = "";

  it("seul l'administrateur gère l'équipe", async () => {
    assert.equal((await api("/api/admin/team")).status, 401);
    assert.equal((await api("/api/admin/team", { token: await clientToken() })).status, 403);
    const res = await api("/api/admin/team", { token: await adminToken() });
    assert.equal(res.status, 200);
    assert.ok(res.body.permissions.includes("messages"));
  });

  it("l'administrateur crée un membre avec des droits choisis", async () => {
    const res = await api("/api/admin/team", { method: "POST", token: await adminToken(), body: { ...STAFF, role: "staff", permissions: ["messages", "messages", "devis"] } });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.member.permissions, ["messages", "devis"]);
    assert.equal(res.body.member.passwordHash, undefined);
    staffId = res.body.member.id;
    const duplicate = await api("/api/admin/team", { method: "POST", token: await adminToken(), body: { ...STAFF, role: "staff" } });
    assert.equal(duplicate.status, 409);
    const badRight = await api("/api/admin/team", { method: "POST", token: await adminToken(), body: { ...STAFF, email: "x@test.local", role: "staff", permissions: ["tout"] } });
    assert.ok([400, 422].includes(badRight.status));
  });

  it("l'équipe se connecte par sa page, les clients par /login, sans révéler les comptes", async () => {
    assert.equal((await login(STAFF.email, STAFF.password, "client")).status, 401);
    assert.equal((await login(ADMIN.email, ADMIN.password, "client")).status, 401);
    await clientToken();
    assert.equal((await login("client@test.local", "Client-123", "team")).status, 401);
    assert.equal((await login("client@test.local", "Client-123", "client")).status, 200);
    const res = await login(STAFF.email, STAFF.password, "team");
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, "staff");
    assert.deepEqual(res.body.user.permissions, ["messages", "devis"]);
    staffToken = res.body.token;
  });

  it("un membre n'accède qu'aux parties cochées", async () => {
    const as = (path: string, init: { method?: string; body?: unknown } = {}) => api(path, { ...init, token: staffToken });
    assert.equal((await as("/api/admin/chat")).status, 200);
    assert.equal((await as("/api/admin/security-quotes")).status, 200);
    assert.equal((await as("/api/admin/contacts")).status, 403);
    assert.equal((await as("/api/admin/payments")).status, 403);
    assert.equal((await as("/api/admin/stats")).status, 403);
    assert.equal((await as("/api/admin/team")).status, 403);
    assert.equal((await as("/api/admin/cms/faq")).status, 403);
    // Réglages : lecture pour toute l'équipe, écriture selon le droit.
    assert.equal((await as("/api/admin/settings/site")).status, 200);
    assert.equal((await as("/api/admin/settings/site", { method: "PUT", body: { brandName: "Pirate" } })).status, 403);
    assert.equal((await as("/api/admin/settings/autre", { method: "PUT", body: {} })).status, 403);
    assert.equal((await as("/api/admin/settings/seo", { method: "PUT", body: { noindex: true } })).status, 403);
  });

  it("un droit ajouté s'applique tout de suite, sans reconnexion", async () => {
    const res = await api(`/api/admin/team/${staffId}`, { method: "PATCH", token: await adminToken(), body: { permissions: ["messages", "demandes"] } });
    assert.equal(res.status, 200);
    assert.equal((await api("/api/admin/contacts", { token: staffToken })).status, 200);
    assert.equal((await api("/api/admin/security-quotes", { token: staffToken })).status, 403);
    // SEO (admin › SEO) : droit « contenu », puis lu par le site public.
    await api(`/api/admin/team/${staffId}`, { method: "PATCH", token: await adminToken(), body: { permissions: ["contenu"] } });
    const seo = { googleVerification: "abc123", pages: { home: { fr: { title: "Accueil" } } } };
    assert.equal((await api("/api/admin/settings/seo", { method: "PUT", token: staffToken, body: seo })).status, 200);
    assert.deepEqual((await api("/api/content/settings/seo")).body.value, seo);
  });

  it("garde toujours un administrateur", async () => {
    const admin = await adminToken();
    const me = (await api("/api/auth/me", { token: admin })).body.user;
    assert.equal((await api(`/api/admin/team/${me.id}`, { method: "PATCH", token: admin, body: { role: "staff" } })).status, 400);
    assert.equal((await api(`/api/admin/team/${me.id}`, { method: "DELETE", token: admin })).status, 400);
  });

  it("un nouveau mot de passe ferme les sessions, la suppression coupe l'accès", async () => {
    const admin = await adminToken();
    await api(`/api/admin/team/${staffId}`, { method: "PATCH", token: admin, body: { password: "Nouveau-456" } });
    assert.equal((await api("/api/admin/chat", { token: staffToken })).status, 401);
    const again = (await login(STAFF.email, "Nouveau-456", "team")).body.token;
    assert.equal((await api(`/api/admin/team/${staffId}`, { method: "DELETE", token: admin })).status, 204);
    assert.equal((await api("/api/admin/chat", { token: again })).status, 401);
  });

  it("un compte client n'est pas modifiable depuis la gestion de l'équipe", async () => {
    const client = (await api("/api/auth/me", { token: await clientToken() })).body.user;
    assert.equal((await api(`/api/admin/team/${client.id}`, { method: "PATCH", token: await adminToken(), body: { role: "admin" } })).status, 404);
  });
});
