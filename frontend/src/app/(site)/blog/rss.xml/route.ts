import { blogHref, getBlogIndex } from "@/lib/blog";
import { getSeoSettings, siteUrl } from "@/lib/seo";
import { brandIdentity, getSiteSettings } from "@/lib/settings";
import { dictionaries } from "@/lib/i18n/dictionaries";

const xml = (text: string) => text.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/** Flux RSS du blog (articles publiés, en français), pour les lecteurs de flux et les agrégateurs. */
export async function GET() {
  const [posts, settings, seo] = await Promise.all([getBlogIndex(), getSiteSettings(), getSeoSettings()]);
  const base = siteUrl();
  const { siteName } = brandIdentity(settings);
  const items = posts.slice(0, 50).map((post) => `    <item>
      <title>${xml(post.title)}</title>
      <link>${base}${blogHref(post)}</link>
      <guid isPermaLink="true">${base}${blogHref(post)}</guid>
      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
      ${post.category ? `<category>${xml(post.category)}</category>` : ""}
      <description>${xml(post.excerpt)}</description>
    </item>`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(`${siteName} — Blog`)}</title>
    <link>${base}/blog</link>
    <atom:link href="${base}/blog/rss.xml" rel="self" type="application/rss+xml" />
    <description>${xml(seo.pages?.blog?.fr?.description || dictionaries.fr.blog.metaDescription)}</description>
    <language>fr</language>
${items.join("\n")}
  </channel>
</rss>`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
