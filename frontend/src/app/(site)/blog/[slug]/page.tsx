import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BlogCard } from "@/components/BlogCard";
import { BlogShare, BlogViewPing } from "@/components/BlogShare";
import { Unavailable } from "@/components/Unavailable";
import { formationHref } from "@/lib/academies";
import { blogHref, getBlogPost, localizePost } from "@/lib/blog";
import { localize } from "@/lib/formation-i18n";
import { dirFor, intlLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/server";
import { Markdown, extractHeadings } from "@/lib/markdown";
import { OG_LOCALE, jsonLd, siteUrl } from "@/lib/seo";
import { ROUND_LOGO, brandIdentity, getSiteSettings } from "@/lib/settings";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [data, { locale }, settings] = await Promise.all([getBlogPost(slug), getDictionary(), getSiteSettings()]);
  if (!data || data === "unavailable") return { title: "Blog" };
  const post = localizePost(data.post, locale);
  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.excerpt;
  const path = blogHref(post);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "article",
      siteName: brandIdentity(settings).siteName,
      locale: OG_LOCALE[locale],
      title,
      description,
      url: path,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      ...(post.authorName ? { authors: [post.authorName] } : {}),
      ...(post.tags.length ? { tags: post.tags } : {}),
      ...(post.coverUrl ? { images: [{ url: post.coverUrl, alt: post.coverAlt || post.title }] } : {}),
    },
    twitter: { card: post.coverUrl ? "summary_large_image" : "summary" },
  };
}

/** Article du blog : sommaire, partage, formation liée, articles proches, données structurées. */
export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [data, { t, locale }, settings] = await Promise.all([getBlogPost(slug), getDictionary(), getSiteSettings()]);
  if (data === null) notFound();
  if (data === "unavailable") return <Unavailable />;
  const b = t.blog;
  const post = localizePost(data.post, locale);
  // Texte pas encore traduit : il garde la langue et le sens de lecture du français (ponctuation correcte en arabe).
  const textLang = (field: "title" | "content") => (locale === "fr" || data.post.translations?.[locale as "en" | "ar"]?.[field]?.trim() ? locale : "fr");
  const related = data.related.map((p) => localizePost(p, locale));
  const headings = extractHeadings(post.content).filter((h) => h.level === 2);
  const date = (value: string) => new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
  const updated = new Date(post.updatedAt).getTime() - new Date(post.publishedAt).getTime() > 86_400_000;
  const formation = post.formation ? localize(post.formation, locale) : null;
  const url = (path: string) => new URL(path, siteUrl()).href;
  const { siteName, logoUrl = ROUND_LOGO } = brandIdentity(settings);

  const article = jsonLd({
    "@type": "BlogPosting",
    headline: post.title,
    description: post.seoDescription || post.excerpt,
    url: url(blogHref(post)),
    mainEntityOfPage: url(blogHref(post)),
    inLanguage: locale,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    ...(post.coverUrl ? { image: url(post.coverUrl) } : {}),
    ...(post.category ? { articleSection: post.category } : {}),
    ...(post.tags.length ? { keywords: post.tags.join(", ") } : {}),
    author: post.authorName ? { "@type": "Person", name: post.authorName } : { "@type": "Organization", name: siteName },
    publisher: { "@type": "Organization", name: siteName, logo: { "@type": "ImageObject", url: url(logoUrl) } },
    ...(formation ? { about: { "@type": "Course", name: formation.name, url: url(formationHref(formation)) } } : {}),
  });
  const breadcrumb = jsonLd({
    "@type": "BreadcrumbList",
    itemListElement: [
      { name: t.nav.home, item: url("/") },
      { name: b.title, item: url("/blog") },
      { name: post.title, item: url(blogHref(post)) },
    ].map((step, index) => ({ "@type": "ListItem", position: index + 1, ...step })),
  });

  return (
    <article dir={dirFor(locale)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: article }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumb }} />
      <BlogViewPing slug={post.slug} />

      {/* En-tête */}
      <header className="border-b border-line">
        <div className="container-site pt-10 pb-10 lg:pt-16">
          <nav aria-label="Fil d'Ariane" className="text-xs uppercase tracking-[0.14em] text-mist">
            <Link href="/" className="hover:text-bone">{t.nav.home}</Link>
            <span className="mx-2 opacity-50">/</span>
            <Link href="/blog" className="hover:text-bone">{b.title}</Link>
            {post.category && (
              <>
                <span className="mx-2 opacity-50">/</span>
                <Link href={`/blog?categorie=${encodeURIComponent(post.category)}`} className="text-gold hover:text-bone">{post.category}</Link>
              </>
            )}
          </nav>
          <h1 lang={textLang("title")} dir={dirFor(textLang("title"))} className="mt-6 max-w-4xl font-display text-4xl uppercase leading-[1.02] text-bone sm:text-5xl lg:text-6xl">{post.title}</h1>
          {post.excerpt && <p lang={textLang("title")} dir={dirFor(textLang("title"))} className="mt-6 max-w-3xl text-lg text-mist">{post.excerpt}</p>}
          <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs uppercase tracking-[0.12em] text-mist">
            {post.authorName && <span>{b.by} <span className="text-bone">{post.authorName}</span></span>}
            <span>{b.publishedOn} <time dateTime={post.publishedAt}>{date(post.publishedAt)}</time></span>
            {updated && <span>· {b.updatedOn} <time dateTime={post.updatedAt}>{date(post.updatedAt)}</time></span>}
            <span>· {post.readingMinutes} {b.minutes}</span>
          </p>
        </div>
        {post.coverUrl && (
          <div className="container-site pb-10">
            <div className="relative aspect-[21/9] overflow-hidden border border-line bg-ink-3">
              <Image src={post.coverUrl} alt={post.coverAlt || post.title} fill priority unoptimized sizes="100vw" className="object-cover" />
            </div>
          </div>
        )}
      </header>

      {/* Contenu + sommaire */}
      <div className="container-site grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:py-16">
        <div className="min-w-0 max-w-3xl">
          {headings.length >= 3 && (
            <details className="mb-8 border border-line bg-ink-2 p-5 lg:hidden">
              <summary className="cursor-pointer text-xs uppercase tracking-[0.14em] text-gold">{b.toc}</summary>
              <ol className="mt-4 space-y-2 text-sm">{headings.map((h) => <li key={h.id}><a href={`#${h.id}`} className="text-mist hover:text-bone">{h.text}</a></li>)}</ol>
            </details>
          )}
          <div lang={textLang("content")} dir={dirFor(textLang("content"))}><Markdown source={post.content} /></div>

          {post.tags.length > 0 && (
            <div className="mt-12 flex flex-wrap items-center gap-2 border-t border-line pt-6">
              <span className="me-2 text-xs uppercase tracking-[0.14em] text-mist">{b.tags}</span>
              {post.tags.map((tag) => <span key={tag} className="border border-line px-3 py-1 text-xs text-mist">#{tag}</span>)}
            </div>
          )}

          <div className="mt-8">
            <BlogShare url={url(blogHref(post))} title={post.title} labels={{ share: b.share, copy: b.copyLink, copied: b.copied }} />
          </div>

          {/* Formation liée ou contact */}
          <aside className={`mt-12 grid gap-6 border border-gold/40 bg-gradient-to-br from-gold/10 to-transparent p-6 sm:items-center sm:p-8 ${formation?.coverUrl ? "sm:grid-cols-[8rem_1fr]" : ""}`}>
            {formation?.coverUrl ? (
              <div className="relative hidden aspect-square overflow-hidden border border-line sm:block"><Image src={formation.coverUrl} alt="" fill unoptimized sizes="128px" className="object-cover" /></div>
            ) : null}
            <div>
              <p className="eyebrow text-gold">{formation ? b.ctaEyebrow : b.title}</p>
              <p className="mt-2 font-display text-2xl uppercase text-bone">{formation ? formation.name : b.ctaTitle}</p>
              <p className="mt-2 text-sm text-mist">{formation ? formation.summary || formation.headline : b.ctaText}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                {formation && <Link href={formationHref(formation)} className="btn btn-primary">{b.ctaButton}</Link>}
                <Link href={`/contact${formation ? `?formation=${formation.slug}` : ""}`} className="btn border border-line text-bone">{b.ctaContact}</Link>
              </div>
            </div>
          </aside>
        </div>

        {headings.length >= 3 && (
          <aside className="hidden lg:block">
            <nav aria-label={b.toc} className="sticky top-28 border-s border-line ps-5">
              <p className="text-xs uppercase tracking-[0.14em] text-gold">{b.toc}</p>
              <ol className="mt-4 space-y-3 text-sm">{headings.map((h) => <li key={h.id}><a href={`#${h.id}`} className="text-mist transition-colors hover:text-bone">{h.text}</a></li>)}</ol>
            </nav>
          </aside>
        )}
      </div>

      {related.length > 0 && (
        <section className="border-t border-line bg-ink-2 py-14 lg:py-20">
          <div className="container-site">
            <div className="mb-8 flex items-end justify-between gap-4">
              <h2 className="heading-lg">{b.related}</h2>
              <Link href="/blog" className="text-xs uppercase tracking-[0.14em] text-gold hover:text-bone">{b.back} →</Link>
            </div>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => <li key={p.id}><BlogCard post={p} minutes={b.minutes} readMore={b.readMore} dateLabel={date(p.publishedAt)} /></li>)}
            </ul>
          </div>
        </section>
      )}
    </article>
  );
}
