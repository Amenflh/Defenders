import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { BlogCard } from "@/components/BlogCard";
import { PageIntro } from "@/components/PageIntro";
import { Unavailable } from "@/components/Unavailable";
import { getBlogList, localizePost } from "@/lib/blog";
import { intlLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const params = await searchParams;
  const meta = await pageMetadata("blog");
  // Recherche et pages suivantes : pas d'index séparé dans Google (la page 1 reste la référence).
  const filtered = params.q || (params.page && params.page !== "1");
  return {
    ...meta,
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
    alternates: { ...meta.alternates, types: { "application/rss+xml": "/blog/rss.xml" } },
  };
}

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim().slice(0, 100) : "");

/** Blog : article à la une, catégories, recherche, pagination numérotée. */
export default async function BlogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const q = one(params.q);
  const category = one(params.categorie);
  const page = Math.max(1, Math.min(1000, Number(one(params.page)) || 1));
  const [{ t, locale }, list] = await Promise.all([getDictionary(), getBlogList({ page, category, q })]);
  const b = t.blog;
  if (!list) return <Unavailable />;

  const date = (value: string) => new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
  const href = (changes: { categorie?: string; page?: number }) => {
    const next = new URLSearchParams();
    const target = { q, categorie: category, ...changes };
    if (target.q) next.set("q", target.q);
    if (target.categorie) next.set("categorie", target.categorie);
    if (target.page && target.page > 1) next.set("page", String(target.page));
    return `/blog${next.size ? `?${next}` : ""}`;
  };
  // À la une : seulement sur la première page sans filtre, et sans doublon dans la grille.
  const featured = page === 1 && !q && !category && list.featured ? localizePost(list.featured, locale) : null;
  const posts = list.posts.filter((p) => p.id !== featured?.id).map((p) => localizePost(p, locale));

  return (
    <>
      <PageIntro eyebrow={b.eyebrow} title={b.title}>{b.intro}</PageIntro>
      <section className="py-14 lg:py-20">
        <div className="container-site">
          {/* Recherche et catégories */}
          <div className="mb-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <nav aria-label={b.title} className="flex flex-wrap gap-2">
              <Link href={href({ categorie: undefined })} aria-current={!category ? "page" : undefined} className={`inline-flex min-h-10 items-center border px-4 text-xs uppercase tracking-[0.12em] transition-colors ${!category ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>{b.all}</Link>
              {list.categories.map((c) => (
                <Link key={c.name} href={href({ categorie: c.name })} aria-current={category === c.name ? "page" : undefined} className={`inline-flex min-h-10 items-center gap-2 border px-4 text-xs uppercase tracking-[0.12em] transition-colors ${category === c.name ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>
                  {c.name} <span className="opacity-60">{c.count}</span>
                </Link>
              ))}
            </nav>
            <form action="/blog" role="search" className="flex w-full max-w-md">
              {category && <input type="hidden" name="categorie" value={category} />}
              <label className="sr-only" htmlFor="blog-q">{b.searchPlaceholder}</label>
              <input id="blog-q" name="q" defaultValue={q} placeholder={b.searchPlaceholder} className="min-h-11 flex-1 border border-line bg-ink-2 px-4 text-sm text-bone placeholder:text-mist/70 focus:border-gold focus:outline-none" />
              <button type="submit" className="min-h-11 border border-s-0 border-gold bg-gold px-5 text-xs uppercase tracking-[0.12em] text-ink">{b.search}</button>
            </form>
          </div>

          {featured && (
            <div className="mb-10">
              <p className="eyebrow mb-4 text-gold">{b.featured}</p>
              <BlogCard post={featured} large minutes={b.minutes} readMore={b.readMore} dateLabel={date(featured.publishedAt)} />
            </div>
          )}

          {posts.length === 0 && !featured ? (
            <div className="border border-line bg-ink-2 p-10 text-center">
              <p className="text-mist">{q || category ? b.noResults : b.empty}</p>
              {(q || category) && <Link href="/blog" className="mt-4 inline-block text-sm text-gold underline">{b.clear}</Link>}
            </div>
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <li key={post.id}><BlogCard post={post} minutes={b.minutes} readMore={b.readMore} dateLabel={date(post.publishedAt)} /></li>
              ))}
            </ul>
          )}

          {list.pages > 1 && (
            <nav aria-label={b.pagination} className="mt-12 flex flex-wrap items-center justify-center gap-2">
              {page > 1 && <Link href={href({ page: page - 1 })} className="inline-flex min-h-10 items-center border border-line px-4 text-xs uppercase text-mist hover:text-bone">{b.previous}</Link>}
              {Array.from({ length: list.pages }, (_, n) => n + 1).map((n) => (
                <Link key={n} href={href({ page: n })} aria-current={n === page ? "page" : undefined} className={`inline-flex size-10 items-center justify-center border text-sm ${n === page ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>{n}</Link>
              ))}
              {page < list.pages && <Link href={href({ page: page + 1 })} className="inline-flex min-h-10 items-center border border-line px-4 text-xs uppercase text-mist hover:text-bone">{b.next}</Link>}
            </nav>
          )}

          <p className="mt-12 text-center text-xs text-mist"><a href="/blog/rss.xml" className="underline hover:text-bone">{b.rss}</a></p>
        </div>
      </section>
    </>
  );
}
