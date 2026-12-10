import type { Metadata } from "next";
import Link from "next/link";
import { listAdminPosts, type AdminPostRow } from "./data";
import { PostRowActions } from "./PostRowActions";

export const metadata: Metadata = { title: "Blog · Espace admin" };

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Tunis" });

function state(post: AdminPostRow) {
  if (post.status === "draft") return { label: "Brouillon", tone: "border-gold/60 text-gold" };
  if (post.publishedAt && new Date(post.publishedAt) > new Date()) return { label: `Programmé · ${dateFr(post.publishedAt)}`, tone: "border-sky-400/60 text-sky-300" };
  return { label: "En ligne", tone: "border-emerald-500/60 text-emerald-500" };
}

/** Langues remplies d'un article (le français est toujours là). */
const languages = (post: AdminPostRow) => ["FR", ...(["en", "ar"] as const).filter((l) => post.translations?.[l]?.title?.trim()).map((l) => l.toUpperCase())];

export default async function AdminBlogPage({ searchParams }: { searchParams: Promise<{ filtre?: string }> }) {
  const [posts, { filtre }] = await Promise.all([listAdminPosts(), searchParams]);
  const now = new Date();
  const counts = posts
    ? {
        tous: posts.length,
        enligne: posts.filter((p) => p.status === "published" && p.publishedAt && new Date(p.publishedAt) <= now).length,
        programmes: posts.filter((p) => p.status === "published" && p.publishedAt && new Date(p.publishedAt) > now).length,
        brouillons: posts.filter((p) => p.status === "draft").length,
      }
    : null;
  const shown = (posts ?? []).filter((p) => {
    const s = state(p).label;
    if (filtre === "enligne") return s === "En ligne";
    if (filtre === "programmes") return s.startsWith("Programmé");
    if (filtre === "brouillons") return p.status === "draft";
    return true;
  });
  const totalViews = (posts ?? []).reduce((sum, p) => sum + p.views, 0);

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow text-gold">Contenu du site</p>
          <h1 className="mt-2 font-display text-2xl uppercase text-bone">Blog</h1>
          <p className="mt-2 max-w-2xl text-sm text-mist">
            Des articles utiles (conseils, métiers, préparation aux concours) amènent des visiteurs depuis Google et les réseaux.
            Un article publié apparaît sur /blog ; une date future le programme.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/blog" target="_blank" className="flex min-h-11 items-center border border-line px-4 text-xs uppercase tracking-[0.12em] text-mist hover:text-bone">Voir le blog</Link>
          <Link href="/admin/blog/nouveau" className="flex min-h-11 items-center bg-gold px-5 text-xs font-semibold uppercase tracking-[0.12em] text-ink hover:bg-bone">+ Nouvel article</Link>
        </div>
      </div>

      {counts === null ? (
        <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">Impossible de charger les articles : l&apos;API ne répond pas.</p>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
            {([["tous", "Tous"], ["enligne", "En ligne"], ["programmes", "Programmés"], ["brouillons", "Brouillons"]] as const).map(([key, label]) => {
              const active = (filtre ?? "tous") === key;
              return (
                <Link key={key} href={key === "tous" ? "/admin/blog" : `/admin/blog?filtre=${key}`} aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-2 border px-3 uppercase tracking-wider ${active ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>
                  {label} <span className={active ? "text-ink/70" : "text-mist/70"}>{counts[key]}</span>
                </Link>
              );
            })}
            <span className="ms-auto text-mist">{totalViews.toLocaleString("fr-FR")} lectures au total</span>
          </div>

          {shown.length === 0 ? (
            <div className="border border-dashed border-line p-10 text-center">
              <p className="text-bone">{posts!.length === 0 ? "Aucun article pour l'instant." : "Aucun article dans ce filtre."}</p>
              {posts!.length === 0 && (
                <p className="mt-2 text-sm text-mist">
                  Idée pour commencer : « Comment devenir agent de sécurité en Tunisie », « 5 erreurs du débutant en salle »…{" "}
                  <Link href="/admin/blog/nouveau" className="text-gold underline">Écrire le premier article</Link>
                </p>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line border border-line">
              {shown.map((post) => {
                const s = state(post);
                return (
                  <li key={post.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                    <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden border border-line bg-ink-2 sm:w-32">
                      {post.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={post.coverUrl} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
                      ) : (
                        <span className="absolute inset-0 grid place-items-center text-xs text-mist">Sans image</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`border px-2 py-0.5 ${s.tone}`}>{s.label}</span>
                        {post.featured && <span className="border border-gold/60 px-2 py-0.5 text-gold">★ À la une</span>}
                        {post.category && <span className="text-mist">{post.category}</span>}
                      </div>
                      <Link href={`/admin/blog/${post.id}`} className="mt-1 block truncate font-display text-lg uppercase text-bone hover:text-gold">{post.title}</Link>
                      <p className="mt-1 text-xs text-mist">
                        /blog/{post.slug} · {languages(post).join(" · ")} · {post.views.toLocaleString("fr-FR")} lectures · modifié le {dateFr(post.updatedAt)}
                      </p>
                    </div>
                    <PostRowActions id={post.id} slug={post.slug} status={post.status} title={post.title} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
