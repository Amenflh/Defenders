import type { ReactNode } from "react";

/**
 * Markdown simple des articles du blog, rendu en éléments React (jamais de HTML brut : aucun script possible).
 * ## Titre, ### Sous-titre, paragraphes, **gras**, *italique*, [lien](https://…), ![image](/…), listes - et 1.,
 * > citation, > [!astuce] encadré, --- séparateur, `code`, et une vidéo YouTube seule sur sa ligne.
 */

export type Heading = { id: string; text: string; level: 2 | 3 };

const safeUrl = (url: string) => (/^https?:\/\/\S+$/i.test(url) || /^\/(?!\/)\S*$/.test(url) || /^(mailto|tel):\S+$/i.test(url) ? url : null);

/** Identifiant d'ancre lisible (« Pourquoi le Pilates ? » → pourquoi-le-pilates), unique dans l'article. */
export function slugifyHeading(text: string, used: Map<string, number>): string {
  const base = text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "section";
  const count = used.get(base) ?? 0;
  used.set(base, count + 1);
  return count ? `${base}-${count + 1}` : base;
}

const plain = (text: string) => text.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").trim();

/** Titres ## et ### de l'article (sommaire). */
export function extractHeadings(markdown: string): Heading[] {
  const used = new Map<string, number>();
  return markdown.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
    if (!match) return [];
    const text = plain(match[2]);
    return [{ id: slugifyHeading(text, used), text, level: match[1].length as 2 | 3 }];
  });
}

/** Texte en ligne : gras, italique, code, liens, images. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(!\[([^\]]*)\]\(([^)\s]+)\))|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`)/g;
  let last = 0;
  let index = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${index++}`;
    if (m[1]) {
      const src = safeUrl(m[3]);
      // eslint-disable-next-line @next/next/no-img-element -- image saisie dans l'article (domaine quelconque)
      if (src) out.push(<img key={k} src={src} alt={m[2]} loading="lazy" className="my-6 w-full border border-line" />);
    } else if (m[4]) {
      const href = safeUrl(m[6]);
      const external = href?.startsWith("http");
      out.push(href ? <a key={k} href={href} {...(external ? { target: "_blank", rel: "noopener" } : {})} className="text-gold underline underline-offset-4 hover:text-bone">{inline(m[5], k)}</a> : m[5]);
    } else if (m[7]) out.push(<strong key={k} className="font-semibold text-bone">{inline(m[8], k)}</strong>);
    else if (m[9]) out.push(<em key={k}>{inline(m[10], k)}</em>);
    else if (m[11]) out.push(<code key={k} className="rounded bg-ink-3 px-1.5 py-0.5 text-[0.9em]">{m[12]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const youtubeId = (line: string) => line.trim().match(/^https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})\S*$/)?.[1];

/** Article complet. */
export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  const used = new Map<string, number>();
  let i = 0;
  const key = () => `b${blocks.length}`;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const heading = line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const id = slugifyHeading(plain(heading[2]), used);
      blocks.push(heading[1].length === 2
        ? <h2 key={key()} id={id} className="mt-12 scroll-mt-28 font-display text-2xl uppercase leading-tight text-bone sm:text-3xl">{inline(heading[2], id)}</h2>
        : <h3 key={key()} id={id} className="mt-8 scroll-mt-28 font-display text-xl uppercase text-bone">{inline(heading[2], id)}</h3>);
      i++; continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { blocks.push(<hr key={key()} className="my-10 border-line" />); i++; continue; }

    const video = youtubeId(line);
    if (video) {
      blocks.push(
        <div key={key()} className="my-8 aspect-video overflow-hidden border border-line bg-ink-3">
          <iframe src={`https://www.youtube-nocookie.com/embed/${video}`} title="Vidéo" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen className="size-full" />
        </div>,
      );
      i++; continue;
    }

    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      const callout = quote[0]?.match(/^\[!(astuce|important|info|tip|note|warning|attention)\]\s*(.*)$/i);
      if (callout) {
        const body = [callout[2], ...quote.slice(1)].filter(Boolean).join(" ");
        const warn = /important|warning|attention/i.test(callout[1]);
        blocks.push(
          <aside key={key()} className={`my-8 border-s-4 p-5 ${warn ? "border-amber-400 bg-amber-500/10" : "border-gold bg-gold/10"}`}>
            <p className="text-sm leading-relaxed text-bone">{inline(body, key())}</p>
          </aside>,
        );
      } else {
        blocks.push(<blockquote key={key()} className="my-8 border-s-2 border-gold ps-6 font-display text-xl leading-snug text-bone sm:text-2xl">{inline(quote.join(" "), key())}</blockquote>);
      }
      continue;
    }

    const bullet = /^\s*[-*]\s+/;
    const ordered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || ordered.test(line)) {
      const isOrdered = ordered.test(line);
      const items: string[] = [];
      while (i < lines.length && (isOrdered ? ordered : bullet).test(lines[i])) items.push(lines[i++].replace(isOrdered ? ordered : bullet, ""));
      const k = key();
      const children = items.map((item, n) => <li key={n} className="ps-1">{inline(item, `${k}-${n}`)}</li>);
      blocks.push(isOrdered
        ? <ol key={k} className="my-6 list-decimal space-y-2 ps-6 marker:text-gold">{children}</ol>
        : <ul key={k} className="my-6 list-disc space-y-2 ps-6 marker:text-gold">{children}</ul>);
      continue;
    }

    // Paragraphe : lignes consécutives jusqu'à une ligne vide ou un autre bloc.
    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|>|\s*[-*]\s|\s*\d+[.)]\s|-{3,}$)/.test(lines[i]) && !youtubeId(lines[i])) paragraph.push(lines[i++]);
    if (!paragraph.length) { blocks.push(<p key={key()}>{inline(lines[i++], key())}</p>); continue; }
    const k = key();
    blocks.push(<p key={k} className="my-5">{inline(paragraph.join(" "), k)}</p>);
  }

  return <div className="text-[1.05rem] leading-[1.85] text-mist">{blocks}</div>;
}

/** Nombre de minutes de lecture (≈ 200 mots / minute). */
export const readingMinutes = (text: string) => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200));
