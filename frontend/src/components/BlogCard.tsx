import Image from "next/image";
import Link from "next/link";
import { blogHref, type BlogCard as Card } from "@/lib/blog";

/** Carte d'article (liste du blog, articles proches). */
export function BlogCard({ post, minutes, readMore, dateLabel, large = false }: { post: Card; minutes: string; readMore: string; dateLabel: string; large?: boolean }) {
  return (
    <article className={`group relative flex h-full flex-col overflow-hidden border border-line bg-ink-2 transition-colors hover:border-gold/60 ${large ? "lg:grid lg:grid-cols-[1.15fr_1fr]" : ""}`}>
      <div className={`relative overflow-hidden bg-ink-3 ${large ? "aspect-[16/10] lg:aspect-auto lg:min-h-[22rem]" : "aspect-[16/10]"}`}>
        {post.coverUrl ? (
          <Image src={post.coverUrl} alt={post.coverAlt || post.title} fill unoptimized sizes={large ? "(min-width: 1024px) 55vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} className="object-cover transition duration-700 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(201,163,106,0.25),transparent_60%)]" aria-hidden="true" />
        )}
        {post.category && <span className="absolute start-4 top-4 bg-ink/85 px-3 py-1.5 text-xs uppercase tracking-[0.12em] text-gold backdrop-blur">{post.category}</span>}
      </div>
      <div className={`flex flex-1 flex-col p-6 ${large ? "lg:p-10" : ""}`}>
        <p className="text-xs uppercase tracking-[0.14em] text-mist">
          <time dateTime={post.publishedAt}>{dateLabel}</time> · {post.readingMinutes} {minutes}
        </p>
        <h3 className={`mt-3 font-display uppercase leading-tight text-bone ${large ? "text-3xl lg:text-4xl" : "text-xl"}`}>
          <Link href={blogHref(post)} className="after:absolute after:inset-0 focus-visible:outline-none">{post.title}</Link>
        </h3>
        {post.excerpt && <p className={`mt-3 text-mist ${large ? "text-base" : "line-clamp-3 text-sm"}`}>{post.excerpt}</p>}
        <span className="mt-auto pt-6 text-xs uppercase tracking-[0.14em] text-gold transition-colors group-hover:text-bone">{readMore} →</span>
      </div>
    </article>
  );
}
