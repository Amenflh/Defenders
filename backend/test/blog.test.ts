import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma, useApi } from "./helpers.js";

/** Blog : gestion dans l'admin (droit « contenu »), seuls les articles publiés et datés du passé sont visibles. */
describe("blog", () => {
  const { api, adminToken, clientToken } = useApi();
  const post = (overrides: Record<string, unknown> = {}) => ({
    slug: "bien-debuter-pilates",
    title: "Bien débuter le Pilates",
    excerpt: "Les bases pour commencer.",
    content: "## Pourquoi\n\nUn texte de test.",
    category: "Pilates",
    tags: ["débutant", "débutant", "santé"],
    translations: { en: { title: "Getting started with Pilates" } },
    ...overrides,
  });

  it("réserve la gestion à l'équipe", async () => {
    assert.equal((await api("/api/admin/blog")).status, 401);
    assert.equal((await api("/api/admin/blog", { token: await clientToken() })).status, 403);
  });

  it("brouillon invisible, publication, programmation, lecture comptée", async () => {
    const token = await adminToken();
    const created = await api("/api/admin/blog", { method: "POST", token, body: post() });
    assert.equal(created.status, 201);
    const { id } = created.body.post;
    assert.deepEqual(created.body.post.tags, ["débutant", "santé"]);
    assert.equal(created.body.post.publishedAt, null);
    assert.equal((await api("/api/blog/bien-debuter-pilates")).status, 404);
    assert.equal((await api("/api/admin/blog", { method: "POST", token, body: post() })).status, 409);

    // Publié sans date : en ligne tout de suite.
    const published = await api(`/api/admin/blog/${id}`, { method: "PATCH", token, body: { status: "published" } });
    assert.equal(published.status, 200);
    assert.ok(published.body.post.publishedAt);
    const read = await api("/api/blog/bien-debuter-pilates");
    assert.equal(read.status, 200);
    assert.equal(read.body.post.translations.en.title, "Getting started with Pilates");
    assert.equal(read.body.post.readingMinutes, 1);
    assert.equal("views" in read.body.post, false);
    const list = await api("/api/blog?category=Pilates");
    assert.equal(list.body.total, 1);
    assert.deepEqual(list.body.categories, [{ name: "Pilates", count: 1 }]);
    assert.equal("content" in list.body.posts[0], false);
    assert.equal((await api(`/api/blog?q=${encodeURIComponent("texte de test")}`)).body.total, 1);
    assert.equal((await api(`/api/blog?tag=${encodeURIComponent("santé")}`)).body.total, 1);

    assert.equal((await api("/api/blog/bien-debuter-pilates/view", { method: "POST" })).status, 204);
    assert.equal((await prisma.blogPost.findUniqueOrThrow({ where: { id } })).views, 1);

    // Date future : programmé, invisible jusque-là.
    const later = new Date(Date.now() + 86_400_000).toISOString();
    assert.equal((await api(`/api/admin/blog/${id}`, { method: "PATCH", token, body: { publishedAt: later } })).status, 200);
    assert.equal((await api("/api/blog/bien-debuter-pilates")).status, 404);
    assert.equal((await api("/api/blog")).body.total, 0);

    // L'éditeur renvoie une date vide en republiant : l'article reste daté et visible.
    const republished = await api(`/api/admin/blog/${id}`, { method: "PATCH", token, body: { status: "published", publishedAt: null } });
    assert.ok(republished.body.post.publishedAt);
    assert.equal((await api("/api/blog/bien-debuter-pilates")).status, 200);

    assert.equal((await api(`/api/admin/blog/${id}`, { method: "DELETE", token })).status, 204);
    assert.equal((await api(`/api/admin/blog/${id}`, { method: "DELETE", token })).status, 404);
  });

  it("refuse une adresse invalide et un lien d'image dangereux", async () => {
    const token = await adminToken();
    assert.ok([400, 422].includes((await api("/api/admin/blog", { method: "POST", token, body: post({ slug: "Pas Bon!" }) })).status));
    assert.ok([400, 422].includes((await api("/api/admin/blog", { method: "POST", token, body: post({ slug: "autre", coverUrl: "javascript:alert(1)" }) })).status));
  });
});
