"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { LOCALE_LABELS, LOCALES, dirFor, type Locale } from "@/lib/i18n/config";
import { SEO_LIMITS, SEO_PAGES, verificationCode, type SeoPageKey, type SeoSettings, type SeoText } from "@/lib/seo-pages";
import { ImageUpload } from "../ImageUpload";
import { saveImageAltAction, saveSeoAction } from "./actions";

export type SeoDefaults = Record<SeoPageKey, Record<Locale, { title: string; description: string }>>;
type WeakImage = { id: number; url: string; title: string };
type FormationSeo = { id: number; name: string; path: string; defaults: Record<Locale, { title: string; description: string }> };

const input = "w-full border border-line bg-ink px-3 py-3 text-sm text-bone placeholder:text-mist/60 focus:border-gold focus:outline-none";

export function SeoEditor({ initial, defaults, siteName, siteUrl, weakImages, imageCount, formations }: {
  initial: SeoSettings;
  defaults: SeoDefaults;
  siteName: string;
  siteUrl: string;
  weakImages: WeakImage[] | null;
  imageCount: number;
  formations: FormationSeo[] | null;
}) {
  const [value, setValue] = useState<SeoSettings>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [locale, setLocale] = useState<Locale>("fr");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const dirty = JSON.stringify(value) !== saved;

  // Modifications non enregistrées : le navigateur demande confirmation avant de quitter la page.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (changes: Partial<SeoSettings>) => {
    setValue((old) => ({ ...old, ...changes }));
    setMessage(null);
  };
  const setPage = (key: SeoPageKey, field: keyof SeoText, text: string) => {
    setValue((old) => ({
      ...old,
      pages: { ...old.pages, [key]: { ...old.pages?.[key], [locale]: { ...old.pages?.[key]?.[locale], [field]: text } } },
    }));
    setMessage(null);
  };
  const setFormation = (id: number, field: keyof SeoText, text: string) => {
    const key = String(id);
    setValue((old) => ({
      ...old,
      formations: { ...old.formations, [key]: { ...old.formations?.[key], [locale]: { ...old.formations?.[key]?.[locale], [field]: text } } },
    }));
    setMessage(null);
  };
  const save = () => startTransition(async () => {
    const result = await saveSeoAction(value);
    if (result.ok) setSaved(JSON.stringify(value));
    setMessage(result.ok ? { text: "Enregistré. Google verra les changements à son prochain passage.", error: false } : { text: result.message ?? "Enregistrement impossible.", error: true });
  });

  const googleLinked = !!verificationCode(value.googleVerification);
  const customPages = SEO_PAGES.filter(({ key }) => LOCALES.some((l) => value.pages?.[key]?.[l]?.title?.trim() || value.pages?.[key]?.[l]?.description?.trim())).length;
  const sitemapUrl = `${siteUrl}/sitemap.xml`;

  return (
    <div className="space-y-10">
      {/* ---------------- Bilan */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Check ok={!value.noindex} title="Visible sur Google" text={value.noindex ? "Caché : le site est en mode test." : "Google peut explorer le site."} />
        <Check ok={googleLinked} title="Google Search Console" text={googleLinked ? "Code de vérification ajouté." : "À relier (voir ci-dessous)."} />
        <Check ok={customPages === SEO_PAGES.length} title="Pages rédigées" text={`${customPages} / ${SEO_PAGES.length} pages avec un titre ou une description propre.`} />
        <Check ok={weakImages !== null && weakImages.length === 0} title="Textes des images" text={weakImages === null ? "Médiathèque indisponible." : weakImages.length ? `${weakImages.length} image(s) sur ${imageCount} sans texte utile.` : `Les ${imageCount} images ont un texte.`} />
      </div>

      {/* ---------------- Google */}
      <Panel title="Google Search Console" intro="Relie le site à votre compte Google : vous y voyez les recherches qui amènent des visiteurs et les pages indexées.">
        <ol className="list-decimal space-y-1 ps-5 text-sm text-mist">
          <li>Ouvrez <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="text-gold underline">Google Search Console</a> et ajoutez une propriété « Préfixe de l&apos;URL » : <span className="text-bone">{siteUrl}</span></li>
          <li>Choisissez la méthode « Balise HTML », copiez la balise et collez-la ci-dessous, puis enregistrez.</li>
          <li>Revenez dans Search Console et cliquez sur « Valider ».</li>
          <li>Menu « Sitemaps » : envoyez <span className="text-bone">{sitemapUrl}</span></li>
        </ol>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <label className="block text-xs text-mist">Code Google (balise HTML ou code seul)
            <input value={value.googleVerification ?? ""} onChange={(e) => set({ googleVerification: e.target.value })} placeholder={'<meta name="google-site-verification" content="…" />'} className={`mt-2 ${input}`} />
            {value.googleVerification && !googleLinked && <span role="alert" className="mt-1 block text-red-300">Code non reconnu : collez la balise complète donnée par Google.</span>}
          </label>
          <label className="block text-xs text-mist">Code Bing Webmaster Tools (facultatif)
            <input value={value.bingVerification ?? ""} onChange={(e) => set({ bingVerification: e.target.value })} placeholder={'<meta name="msvalidate.01" content="…" />'} className={`mt-2 ${input}`} />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-xs">
          <a href="/sitemap.xml" target="_blank" className="text-gold underline">Voir le sitemap</a>
          <a href="/robots.txt" target="_blank" className="text-gold underline">Voir robots.txt</a>
          <a href={`https://search.google.com/test/rich-results?url=${encodeURIComponent(siteUrl)}`} target="_blank" rel="noreferrer" className="text-gold underline">Tester les données structurées</a>
          <a href={`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(siteUrl)}`} target="_blank" rel="noreferrer" className="text-gold underline">Tester la vitesse (PageSpeed)</a>
        </div>
      </Panel>

      {/* ---------------- Partage et visibilité */}
      <Panel title="Partage et visibilité" intro="L'image affichée quand une page du site est partagée sur Facebook, WhatsApp ou LinkedIn (format conseillé : 1200 × 630).">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <ImageUpload label="Image de partage" url={value.shareImage} onUploaded={(url) => set({ shareImage: url })} />
            {value.shareImage && <button type="button" onClick={() => set({ shareImage: "" })} className="text-xs text-red-300 underline">Retirer (le logo sera utilisé)</button>}
          </div>
          <label className="flex cursor-pointer items-start gap-3 border border-line bg-ink p-4 text-sm">
            <input type="checkbox" checked={!!value.noindex} onChange={(e) => set({ noindex: e.target.checked })} className="mt-1 size-4 accent-[var(--color-gold)]" />
            <span>
              <span className="block text-bone">Cacher le site à Google (mode test)</span>
              <span className="mt-1 block text-xs text-mist">À cocher seulement pendant les essais. Tant que la case est cochée, le site n&apos;apparaît plus dans les recherches.</span>
            </span>
          </label>
        </div>
      </Panel>

      {/* ---------------- Pages */}
      <Panel title="Titres et descriptions des pages" intro="Le titre (≈ 60 caractères) et la description (≈ 160 caractères) affichés par Google. Vide : le texte du site est repris (en gris).">
        <div role="tablist" aria-label="Langue" className="mb-5 flex gap-2">
          {LOCALES.map((l) => (
            <button key={l} type="button" role="tab" aria-selected={locale === l} onClick={() => setLocale(l)} className={`min-h-10 border px-4 text-xs uppercase tracking-wider ${locale === l ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>
              {LOCALE_LABELS[l].name}
            </button>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {SEO_PAGES.map((page) => (
            <SeoCard key={page.key} label={page.label} path={page.path} locale={locale} siteName={siteName} siteUrl={siteUrl} home={page.key === "home"}
              text={value.pages?.[page.key]?.[locale] ?? {}} fallback={defaults[page.key][locale]} onChange={(field, text) => setPage(page.key, field, text)} />
          ))}
        </div>
      </Panel>

      {/* ---------------- Images */}
      <Panel title="Textes des images" intro="Google lit le texte d'une image pour comprendre ce qu'elle montre. Décrivez-la en quelques mots (ex. « Cours de Pilates sur reformer à Hammamet »).">
        {weakImages === null ? (
          <p role="alert" className="text-sm text-red-300">Impossible de charger la médiathèque.</p>
        ) : weakImages.length === 0 ? (
          <p className="text-sm text-mist">Toutes les images de la médiathèque ont un texte. Bravo.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {weakImages.map((image) => <AltRow key={image.id} image={image} />)}
          </ul>
        )}
        <p className="mt-4 text-xs text-mist">Les photos des formations, de l&apos;équipe et des partenaires prennent le nom de la formation, de la personne ou du partenaire.</p>
      </Panel>

      {/* ---------------- Formations */}
      <Panel title="Pages des formations" intro="Chaque formation publiée a sa page. Vide : Google affiche le nom et le résumé de la formation (en gris). Même langue que ci-dessus.">
        {formations === null ? (
          <p role="alert" className="text-sm text-red-300">Impossible de charger les formations.</p>
        ) : formations.length === 0 ? (
          <p className="text-sm text-mist">Aucune formation publiée.</p>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {formations.map((f) => (
              <SeoCard key={f.id} label={f.name} path={f.path} locale={locale} siteName={siteName} siteUrl={siteUrl}
                text={value.formations?.[String(f.id)]?.[locale] ?? {}} fallback={f.defaults[locale]} onChange={(field, text) => setFormation(f.id, field, text)}
                extra={<Link href={`/admin/formations/${f.id}`} className="text-xs text-gold underline">Modifier la formation</Link>} />
            ))}
          </div>
        )}
      </Panel>

      {/* ---------------- Assistants IA */}
      <Panel title="Assistants IA (ChatGPT, Claude, Perplexity, Gemini)" intro="Les assistants IA répondent de plus en plus à la place de Google. Le site leur fournit une fiche lisible (llms.txt) et des données structurées (formations, questions fréquentes, fil d'Ariane) pour qu'ils citent Defenders.">
        <div className="grid gap-6 lg:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 border border-line bg-ink p-4 text-sm">
            <input type="checkbox" checked={value.aiCrawlers !== false} onChange={(e) => set({ aiCrawlers: e.target.checked })} className="mt-1 size-4 accent-[var(--color-gold)]" />
            <span>
              <span className="block text-bone">Autoriser les assistants IA à lire le site</span>
              <span className="mt-1 block text-xs text-mist">Conseillé. Décoché : ChatGPT, Claude, Perplexity et Gemini ne lisent plus le site et ne peuvent plus le recommander.</span>
            </span>
          </label>
          <label className="block text-xs text-mist">Présentation de l&apos;académie pour les IA (2 à 4 phrases ; vide : l&apos;accroche du site)
            <textarea value={value.aiSummary ?? ""} onChange={(e) => set({ aiSummary: e.target.value })} rows={4} maxLength={600} placeholder="Defenders Academy forme les coachs sportifs et les agents de sécurité à Hammamet : formations certifiantes…" className={`mt-2 ${input}`} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-xs">
          <a href="/llms.txt" target="_blank" className="text-gold underline">Voir la fiche llms.txt</a>
        </div>
      </Panel>

      {/* ---------------- Enregistrer */}
      <div className="sticky bottom-0 z-30 border border-line bg-ink/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-end gap-4">
          {message ? (
            <p role={message.error ? "alert" : "status"} className={`me-auto text-xs ${message.error ? "text-red-300" : "text-gold"}`}>{message.text}</p>
          ) : (
            <p className="me-auto text-xs text-mist">{dirty ? "Modifications non enregistrées." : "Aucune modification."}</p>
          )}
          {dirty && <button type="button" disabled={pending} onClick={() => { setValue(JSON.parse(saved)); setMessage(null); }} className="text-xs text-mist underline">Annuler</button>}
          <button type="button" disabled={pending || !dirty} onClick={save} className="btn btn-primary disabled:opacity-50">{pending ? "Enregistrement…" : "Enregistrer"}</button>
        </div>
      </div>
    </div>
  );
}

function SeoCard({ label, path, locale, siteName, siteUrl, home = false, text, fallback, onChange, extra }: {
  label: string;
  path: string;
  locale: Locale;
  siteName: string;
  siteUrl: string;
  home?: boolean;
  text: SeoText;
  fallback: { title: string; description: string };
  onChange: (field: keyof SeoText, text: string) => void;
  extra?: React.ReactNode;
}) {
  const title = text.title?.trim() || fallback.title;
  const description = text.description?.trim() || fallback.description;
  return (
    <article className="border border-line bg-ink-2 p-4" dir={dirFor(locale)}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3" dir="ltr">
        <h3 className="font-display text-lg uppercase text-bone">{label}</h3>
        <span className="flex gap-3">{extra}<a href={path || "/"} target="_blank" className="text-xs text-gold underline">{path || "/"}</a></span>
      </div>
      <label className="block text-xs text-mist">Titre
        <input value={text.title ?? ""} onChange={(e) => onChange("title", e.target.value)} placeholder={fallback.title} maxLength={120} className={`mt-1 ${input}`} />
      </label>
      <Counter length={title.length} max={SEO_LIMITS.title} />
      <label className="mt-2 block text-xs text-mist">Description
        <textarea value={text.description ?? ""} onChange={(e) => onChange("description", e.target.value)} placeholder={fallback.description} maxLength={320} rows={3} className={`mt-1 ${input}`} />
      </label>
      <Counter length={description.length} max={SEO_LIMITS.description} min={SEO_LIMITS.descriptionMin} />
      <GooglePreview title={home ? title : `${title} | ${siteName}`} url={`${siteUrl}${path}`} description={description} />
    </article>
  );
}

function Panel({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <section className="border border-line bg-ink-2/40 p-5 sm:p-6">
      <h2 className="font-display text-xl uppercase text-bone">{title}</h2>
      <p className="mt-1 mb-5 max-w-3xl text-sm text-mist">{intro}</p>
      {children}
    </section>
  );
}

function Check({ ok, title, text }: { ok: boolean; title: string; text: string }) {
  return (
    <div className={`border p-4 ${ok ? "border-emerald-400/30 bg-emerald-500/5" : "border-amber-400/30 bg-amber-500/5"}`}>
      <p className={`text-xs uppercase tracking-wider ${ok ? "text-emerald-300" : "text-amber-300"}`}>{ok ? "✓ OK" : "À faire"}</p>
      <p className="mt-1 text-sm text-bone">{title}</p>
      <p className="mt-1 text-xs text-mist">{text}</p>
    </div>
  );
}

/** Longueur affichée par Google : verte dans la bonne plage, orange sinon. */
function Counter({ length, max, min = 0 }: { length: number; max: number; min?: number }) {
  const ok = length >= min && length <= max;
  return <p className={`mt-1 text-end text-xs ${ok ? "text-mist" : "text-amber-300"}`} dir="ltr">{length} / {max}{length > max ? " · sera coupé" : length < min ? " · trop court" : ""}</p>;
}

/** Aperçu approximatif du résultat Google. */
function GooglePreview({ title, url, description }: { title: string; url: string; description: string }) {
  const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
  return (
    <div className="mt-3 rounded bg-white p-3 text-start font-sans" aria-label="Aperçu dans Google">
      <p className="truncate text-xs text-[#4d5156]" dir="ltr">{url}</p>
      <p className="mt-0.5 text-[1.05rem] leading-snug text-[#1a0dab]">{cut(title, SEO_LIMITS.title + 5)}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-[#4d5156]">{cut(description, SEO_LIMITS.description)}</p>
    </div>
  );
}

function AltRow({ image }: { image: WeakImage }) {
  const [title, setTitle] = useState(image.title);
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <li className="flex gap-3 border border-line bg-ink-2 p-3">
      <div className="relative size-20 shrink-0 overflow-hidden border border-line bg-ink">
        <Image src={image.url} alt="" fill sizes="80px" className="object-cover" unoptimized />
      </div>
      <form className="min-w-0 flex-1" onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await saveImageAltAction(image.id, title.trim());
          setState(result.ok ? { ok: true, text: "Enregistré." } : { ok: false, text: result.message ?? "Échec." });
        });
      }}>
        <label className="block text-xs text-mist">Que montre cette image ?
          <input value={title} onChange={(e) => { setTitle(e.target.value); setState(null); }} maxLength={120} placeholder="ex. Séance de musculation encadrée" className={`mt-1 ${input} py-2`} />
        </label>
        <div className="mt-2 flex items-center gap-3">
          <button type="submit" disabled={pending || title.trim().length < 4} className="min-h-10 border border-gold px-3 text-xs uppercase text-gold disabled:opacity-40">{pending ? "…" : "Enregistrer"}</button>
          {state && <span role={state.ok ? "status" : "alert"} className={`text-xs ${state.ok ? "text-gold" : "text-red-300"}`}>{state.text}</span>}
        </div>
      </form>
    </li>
  );
}
