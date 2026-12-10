import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteUrl } from "@/lib/seo";
import { BlogEditor } from "../BlogEditor";
import { EMPTY_POST, getAdminPost, type AdminPost } from "../data";
import { editorOptions } from "../shared";

export const metadata: Metadata = { title: "Modifier un article · Espace admin" };

export default async function EditPostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cree?: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [post, options, { cree }] = await Promise.all([getAdminPost(id), editorOptions(), searchParams]);
  if (post === "not-found") notFound();
  if (post === null) {
    return (
      <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">
        Impossible de charger l&apos;article : l&apos;API ne répond pas. <Link href="/admin/blog" className="underline">Retour au blog</Link>
      </p>
    );
  }
  // Seuls les champs de l'éditeur sont gardés (id, vues et dates techniques ne sont jamais renvoyés à l'API).
  const initial = Object.fromEntries(Object.keys(EMPTY_POST).map((key) => [key, post[key as keyof AdminPost] ?? EMPTY_POST[key as keyof AdminPost]])) as AdminPost;

  return (
    <section>
      <p className="eyebrow text-gold"><Link href="/admin/blog" className="hover:text-bone">← Blog</Link></p>
      <h1 className="mt-2 mb-2 font-display text-2xl uppercase text-bone">{post.title}</h1>
      <p className="mb-8 text-sm text-mist">
        {post.views.toLocaleString("fr-FR")} lectures · modifié le {new Date(post.updatedAt).toLocaleString("fr-FR", { timeZone: "Africa/Tunis" })}
      </p>
      {cree === "1" && <p className="mb-6 border border-emerald-500/50 bg-emerald-500/10 p-4 text-sm">Article enregistré.</p>}
      <BlogEditor id={id} initial={initial} formations={options.formations} categories={options.categories} siteUrl={siteUrl()} />
    </section>
  );
}
