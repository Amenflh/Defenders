"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ACADEMIES, ACADEMY_NAME } from "@/lib/academies";
import { LOCALE_LABELS, LOCALES, dirFor, type Locale } from "@/lib/i18n/config";
import { Markdown, extractHeadings, readingMinutes } from "@/lib/markdown";
import { ImageUpload } from "../ImageUpload";
import { uploadFile } from "../uploadFile";
import { deletePostAction, savePostAction } from "./actions";
import type { AdminPost, PostTranslation } from "./data";

const input = "w-full border border-line bg-ink px-3 py-3 text-sm text-bone placeholder:text-mist/60 focus:border-gold focus:outline-none";
const small = "min-h-10 border border-line px-3 text-xs text-mist hover:border-gold hover:text-bone disabled:opacity-50";

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Date ISO → valeur d'un champ datetime-local (heure de l'ordinateur). */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const EMPTY_T: PostTranslation = { title: "", excerpt: "", content: "", coverAlt: "", seoTitle: "", seoDescription: "" };

type Formation = { id: number; name: string; academy: string };

export function BlogEditor({ id, initial, formations, categories, siteUrl }: {
  id: number | null;
  initial: AdminPost;
  formations: Formation[];
  categories: string[];
  siteUrl: string;
}) {
  const router = useRouter();
  const [post, setPost] = useState<AdminPost>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [slugTouched, setSlugTouched] = useState(!!initial.slug);
  const [locale, setLocale] = useState<Locale>("fr");
  const [view, setView] = useState<"write" | "preview" | "split">("split");
  const [tagDraft, setTagDraft] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = JSON.stringify(post) !== saved;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (changes: Partial<AdminPost>) => {
    setPost((old) => ({ ...old, ...changes }));
    setMessage(null);
  };

  // Champs traduisibles : le français est dans l'article, l'anglais et l'arabe dans translations.
  const text = (field: keyof PostTranslation): string =>
    locale === "fr" ? post[field] : (post.translations[locale as "en" | "ar"]?.[field] ?? "");
  const setText = (field: keyof PostTranslation, value: string) => {
    if (locale === "fr") {
      set({ [field]: value, ...(field === "title" && !slugTouched && !id ? { slug: slugify(value) } : {}) });
      return;
    }
    const l = locale as "en" | "ar";
    setPost((old) => ({ ...old, translations: { ...old.translations, [l]: { ...EMPTY_T, ...old.translations[l], [field]: value } } }));
    setMessage(null);
  };

  /** Insère du Markdown autour de la sélection du texte de l'article. */
  const wrap = (before: string, after = "", placeholder = "") => {
    const el = area.current;
    const value = text("content");
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    setText("content", value.slice(0, start) + before + selected + after + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };
  /** Bloc sur sa propre ligne (titre, liste, citation…). */
  const block = (prefix: string, placeholder: string, after = "") => {
    const value = text("content");
    const start = area.current?.selectionStart ?? value.length;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const needsBreak = lineStart !== start;
    wrap(`${needsBreak ? "\n\n" : ""}${prefix}`, after, placeholder);
  };

  const [uploading, setUploading] = useState(false);
  const insertImage = async (file: File) => {
    setUploading(true);
    const result = await uploadFile(file);
    setUploading(false);
    // Le texte « Décrivez l'image » reste sélectionné : il suffit de taper la description (lue par Google).
    if (result.file?.type === "image") block("![", "Décrivez l'image", `](${result.file.url})`);
    else setMessage({ text: result.error ?? "Échec de l'importation.", error: true });
  };

  const save = (status: "draft" | "published") =>
    startTransition(async () => {
      const next = { ...post, status };
      const result = await savePostAction(id, next);
      if (!result.ok) {
        setMessage({ text: result.message ?? "Enregistrement impossible.", error: true });
        return;
      }
      setPost(next);
      setSaved(JSON.stringify(next));
      if (!id && result.id) {
        router.replace(`/admin/blog/${result.id}?cree=1`);
        return;
      }
      const future = next.publishedAt && new Date(next.publishedAt) > new Date();
      setMessage({ text: status === "draft" ? "Brouillon enregistré (invisible sur le site)." : future ? "Article programmé : il apparaîtra à la date choisie." : "Article publié et visible sur le site.", error: false });
      router.refresh();
    });

  const remove = () => {
    if (!id || !window.confirm(`Supprimer définitivement « ${post.title} » ?`)) return;
    startTransition(async () => {
      const result = await deletePostAction(id);
      if (result.ok) {
        setSaved(JSON.stringify(post));
        router.push("/admin/blog");
      } else setMessage({ text: result.message ?? "Suppression impossible.", error: true });
    });
  };

  const addTag = () => {
    const tags = tagDraft.split(",").map((t) => t.trim()).filter(Boolean);
    if (tags.length) set({ tags: [...new Set([...post.tags, ...tags])].slice(0, 12) });
    setTagDraft("");
  };

  // ---- Contrôles SEO (article en français, la langue principale)
  const words = post.content.split(/\s+/).filter(Boolean).length;
  const headings = extractHeadings(post.content);
  const seoTitle = post.seoTitle || post.title;
  const seoDescription = post.seoDescription || post.excerpt;
  const checks: [boolean, string][] = [
    [seoTitle.length >= 30 && seoTitle.length <= 65, `Titre Google entre 30 et 65 caractères (${seoTitle.length})`],
    [seoDescription.length >= 70 && seoDescription.length <= 160, `Description entre 70 et 160 caractères (${seoDescription.length})`],
    [words >= 300, `Au moins 300 mots (${words})`],
    [headings.some((h) => h.level === 2), "Au moins un intertitre ## dans le texte"],
    [!!post.coverUrl && post.coverAlt.trim().length >= 5, "Image de couverture avec son texte alternatif"],
    [/\]\(\/(?!\/)/.test(post.content) || !!post.formationId, "Un lien vers une page du site ou une formation liée"],
    [!!post.category, "Une catégorie"],
    [LOCALES.every((l) => l === "fr" || !!post.translations[l as "en" | "ar"]?.title?.trim()), "Traduit en anglais et en arabe"],
  ];
  const score = checks.filter(([ok]) => ok).length;

  const live = post.status === "published" && (!post.publishedAt || new Date(post.publishedAt) <= new Date());
  const scheduled = post.status === "published" && !!post.publishedAt && new Date(post.publishedAt) > new Date();
  const dir = dirFor(locale);
  const content = text("content");

  const toolbar: [string, string, () => void][] = [
    ["H2", "Intertitre (apparaît dans le sommaire)", () => block("## ", "Intertitre")],
    ["H3", "Sous-titre", () => block("### ", "Sous-titre")],
    ["G", "Gras", () => wrap("**", "**", "texte en gras")],
    ["I", "Italique", () => wrap("*", "*", "texte en italique")],
    ["Lien", "Lien (https://… ou /page du site)", () => wrap("[", "](https://)", "texte du lien")],
    ["• Liste", "Liste à puces", () => block("- ", "élément")],
    ["1. Liste", "Liste numérotée", () => block("1. ", "étape")],
    ["❝", "Citation", () => block("> ", "citation")],
    ["Astuce", "Encadré « astuce »", () => block("> [!astuce] ", "Le conseil à retenir")],
    ["—", "Séparateur", () => block("---\n\n", "")],
    ["YouTube", "Vidéo YouTube (lien seul sur sa ligne)", () => block("https://www.youtube.com/watch?v=", "ID")],
  ];

  return (
    <div className="space-y-6 pb-4">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ------------------------------------------------ Contenu */}
        <div className="min-w-0 space-y-5">
          <div role="tablist" aria-label="Langue de l'article" className="flex flex-wrap gap-2">
            {LOCALES.map((l) => {
              const filled = l === "fr" ? !!post.title.trim() : !!post.translations[l as "en" | "ar"]?.title?.trim();
              return (
                <button key={l} type="button" role="tab" aria-selected={locale === l} onClick={() => setLocale(l)}
                  className={`flex min-h-10 items-center gap-2 border px-4 text-xs uppercase tracking-wider ${locale === l ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>
                  {LOCALE_LABELS[l].name}
                  <span aria-hidden className={`size-2 rounded-full ${filled ? "bg-emerald-400" : "bg-mist/40"}`} />
                </button>
              );
            })}
          </div>
          {locale !== "fr" && (
            <p className="border border-line bg-ink-2/40 p-3 text-xs text-mist">
              Traduction facultative. Un champ vide reprend le texte français. Si le titre {LOCALE_LABELS[locale].name.toLowerCase()} est vide, la version française est montrée.
            </p>
          )}

          <label className="block text-xs text-mist">Titre de l&apos;article
            <input dir={dir} value={text("title")} onChange={(e) => setText("title", e.target.value)} maxLength={200} placeholder="Ex. Comment devenir agent de sécurité en Tunisie"
              className={`${input} mt-1 font-display text-lg uppercase`} />
          </label>

          {locale === "fr" && (
            <label className="block text-xs text-mist">Adresse (URL)
              <span className="mt-1 flex items-stretch border border-line bg-ink focus-within:border-gold">
                <span className="hidden items-center ps-3 text-mist sm:flex" dir="ltr">{siteUrl.replace(/^https?:\/\//, "")}/blog/</span>
                <input dir="ltr" value={post.slug} onChange={(e) => { setSlugTouched(true); set({ slug: slugify(e.target.value) }); }} maxLength={60}
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-bone focus:outline-none sm:ps-0" />
              </span>
              {id && initial.slug && post.slug !== initial.slug && initial.status === "published" && (
                <span role="alert" className="mt-1 block text-amber-300">Attention : changer l&apos;adresse d&apos;un article publié casse les liens déjà partagés.</span>
              )}
            </label>
          )}

          <label className="block text-xs text-mist">Résumé (carte du blog et partage)
            <textarea dir={dir} value={text("excerpt")} onChange={(e) => setText("excerpt", e.target.value)} maxLength={500} rows={2}
              placeholder="Deux phrases qui donnent envie de lire." className={`${input} mt-1 resize-y`} />
          </label>

          {/* Éditeur Markdown */}
          <div className="border border-line">
            <div className="flex flex-wrap items-center gap-1 border-b border-line bg-ink-2/60 p-2">
              {/* La zone de texte (ref) n'est lue que dans les gestionnaires de clic, jamais pendant le rendu. */}
              {/* eslint-disable-next-line react-hooks/refs */}
              {toolbar.map(([label, title, action]) => (
                <button key={label} type="button" title={title} aria-label={title} onClick={action} className={`${small} ${label === "G" ? "font-bold" : label === "I" ? "italic" : ""}`}>{label}</button>
              ))}
              <label className={`${small} flex cursor-pointer items-center`} title="Image dans le texte">
                {uploading ? "Import…" : "Image"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.currentTarget.value = "";
                  if (file) void insertImage(file);
                }} />
              </label>
              <div role="tablist" aria-label="Affichage" className="ms-auto flex gap-1">
                {([["write", "Écrire"], ["split", "Les deux"], ["preview", "Aperçu"]] as const).map(([key, label]) => (
                  <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)}
                    className={`min-h-10 px-3 text-xs ${key === "split" ? "hidden lg:block" : ""} ${view === key ? "bg-gold text-ink" : "text-mist hover:text-bone"}`}>{label}</button>
                ))}
              </div>
            </div>
            <div className={view === "split" ? "lg:grid lg:grid-cols-2" : ""}>
              <textarea ref={area} dir={dir} value={content} onChange={(e) => setText("content", e.target.value)} rows={24} spellCheck
                aria-label="Texte de l'article (Markdown)"
                placeholder={"Écrivez ici.\n\n## Un intertitre\n\nUn paragraphe avec du **gras** et un [lien](/contact).\n\n- une liste\n- à puces\n\n> [!astuce] Un conseil mis en avant"}
                className={`block min-h-[480px] w-full resize-y bg-ink p-4 font-mono text-sm leading-relaxed text-bone placeholder:text-mist/50 focus:outline-none ${view === "preview" ? "hidden" : ""} ${view === "split" ? "lg:border-e lg:border-line" : ""}`} />
              <div dir={dir} className={`max-h-[720px] overflow-y-auto bg-ink-2/30 p-5 ${view === "write" ? "hidden" : view === "split" ? "hidden lg:block" : ""}`}>
                {content.trim() ? <Markdown source={content} /> : <p className="text-sm text-mist">L&apos;aperçu apparaît ici.</p>}
              </div>
            </div>
            <p className="border-t border-line px-3 py-2 text-xs text-mist">
              {content.split(/\s+/).filter(Boolean).length} mots · {readingMinutes(content)} min de lecture · {extractHeadings(content).length} intertitres
            </p>
          </div>

          {/* Google */}
          <section className="border border-line bg-ink-2/40 p-5">
            <h2 className="font-display text-lg uppercase text-bone">Google et partage</h2>
            <p className="mt-1 mb-4 text-xs text-mist">Vide : le titre et le résumé de l&apos;article sont repris.</p>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <label className="block text-xs text-mist">Titre pour Google <span className="text-mist/70">({text("seoTitle").length}/65)</span>
                  <input dir={dir} value={text("seoTitle")} onChange={(e) => setText("seoTitle", e.target.value)} maxLength={120} placeholder={text("title")} className={`${input} mt-1`} />
                </label>
                <label className="block text-xs text-mist">Description pour Google <span className="text-mist/70">({text("seoDescription").length}/160)</span>
                  <textarea dir={dir} value={text("seoDescription")} onChange={(e) => setText("seoDescription", e.target.value)} maxLength={320} rows={3} placeholder={text("excerpt")} className={`${input} mt-1 resize-y`} />
                </label>
              </div>
              <div dir={dir} className="sx-light-surface border border-line bg-white p-4 text-start" aria-label="Aperçu du résultat Google">
                <p className="truncate text-xs text-[#4d5156]" dir="ltr">{siteUrl.replace(/^https?:\/\//, "")} › blog › {post.slug || "…"}</p>
                <p className="mt-1 line-clamp-2 text-lg leading-snug text-[#1a0dab]">{(text("seoTitle") || text("title") || "Titre de l'article").slice(0, 70)}</p>
                <p className="mt-1 line-clamp-3 text-sm text-[#4d5156]">{(text("seoDescription") || text("excerpt") || "La description de l'article apparaît ici.").slice(0, 170)}</p>
              </div>
            </div>
          </section>
        </div>

        {/* ------------------------------------------------ Réglages */}
        <aside className="space-y-5">
          <section className="border border-line bg-ink-2/40 p-5">
            <h2 className="font-display text-lg uppercase text-bone">Publication</h2>
            <p className="mt-2 text-sm">
              {live ? <span className="text-emerald-400">● En ligne</span> : scheduled ? <span className="text-sky-300">● Programmé</span> : <span className="text-gold">● Brouillon</span>}
            </p>
            <label className="mt-4 block text-xs text-mist">Date de publication
              <input type="datetime-local" value={toLocalInput(post.publishedAt)} onChange={(e) => set({ publishedAt: e.target.value ? new Date(e.target.value).toISOString() : null })} className={`${input} mt-1`} />
              <span className="mt-1 block">Vide : maintenant. Une date future programme l&apos;article.</span>
            </label>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-bone">
              <input type="checkbox" checked={post.featured} onChange={(e) => set({ featured: e.target.checked })} className="mt-1 size-4 accent-[var(--color-gold)]" />
              <span>À la une <span className="block text-xs text-mist">Mis en grand en haut du blog.</span></span>
            </label>
            {id && live && <Link href={`/blog/${initial.slug}`} target="_blank" className="mt-4 inline-block text-xs text-gold underline">Voir l&apos;article sur le site</Link>}
          </section>

          <section className="border border-line bg-ink-2/40 p-5">
            <h2 className="font-display text-lg uppercase text-bone">Image de couverture</h2>
            <div className="mt-3 space-y-3">
              <ImageUpload label="Importer" url={post.coverUrl || undefined} onUploaded={(url) => set({ coverUrl: url })} />
              {post.coverUrl && <button type="button" onClick={() => set({ coverUrl: "" })} className="text-xs text-red-300 underline">Retirer l&apos;image</button>}
              <label className="block text-xs text-mist">Texte alternatif ({LOCALE_LABELS[locale].name})
                <input dir={dir} value={text("coverAlt")} onChange={(e) => setText("coverAlt", e.target.value)} maxLength={200} placeholder="Ce que montre l'image" className={`${input} mt-1`} />
              </label>
            </div>
          </section>

          <section className="space-y-4 border border-line bg-ink-2/40 p-5">
            <h2 className="font-display text-lg uppercase text-bone">Classement</h2>
            <label className="block text-xs text-mist">Catégorie
              <input list="blog-categories" value={post.category} onChange={(e) => set({ category: e.target.value })} maxLength={60} placeholder="Ex. Conseils, Métiers, Concours" className={`${input} mt-1`} />
              <datalist id="blog-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <div className="text-xs text-mist">Mots-clés ({post.tags.length}/12)
              <div className="mt-1 flex gap-2">
                <input value={tagDraft} onChange={(e) => setTagDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} maxLength={40} placeholder="Entrée pour ajouter" className={input} />
                <button type="button" onClick={addTag} className={small}>Ajouter</button>
              </div>
              {post.tags.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {post.tags.map((tag) => (
                    <li key={tag}>
                      <button type="button" onClick={() => set({ tags: post.tags.filter((t) => t !== tag) })} aria-label={`Retirer ${tag}`} className="min-h-9 border border-line px-2 text-xs text-bone hover:border-red-400/60">#{tag} ×</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <label className="block text-xs text-mist">Académie
              <select value={post.academy ?? ""} onChange={(e) => set({ academy: (e.target.value || null) as AdminPost["academy"] })} className={`${input} mt-1`}>
                <option value="">Les deux / aucune</option>
                {ACADEMIES.map((a) => <option key={a} value={a}>{ACADEMY_NAME[a]}</option>)}
              </select>
            </label>
            <label className="block text-xs text-mist">Formation liée (bouton d&apos;inscription en bas de l&apos;article)
              <select value={post.formationId ?? ""} onChange={(e) => set({ formationId: e.target.value ? Number(e.target.value) : null })} className={`${input} mt-1`}>
                <option value="">Aucune (lien vers Contact)</option>
                {formations.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
            <label className="block text-xs text-mist">Auteur
              <input value={post.authorName} onChange={(e) => set({ authorName: e.target.value })} maxLength={120} placeholder="Ex. Coach Amen" className={`${input} mt-1`} />
            </label>
          </section>

          <section className="border border-line bg-ink-2/40 p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg uppercase text-bone">Note SEO</h2>
              <span className={`text-sm ${score >= 7 ? "text-emerald-400" : score >= 5 ? "text-gold" : "text-red-300"}`}>{score}/{checks.length}</span>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {checks.map(([ok, label]) => (
                <li key={label} className={`flex gap-2 ${ok ? "text-mist" : "text-bone"}`}>
                  <span aria-hidden className={ok ? "text-emerald-400" : "text-amber-300"}>{ok ? "✓" : "○"}</span>
                  <span><span className="sr-only">{ok ? "Fait : " : "À faire : "}</span>{label}</span>
                </li>
              ))}
            </ul>
          </section>

          {id && (
            <button type="button" onClick={remove} disabled={pending} className="min-h-11 w-full border border-red-400/40 text-xs uppercase tracking-wider text-red-300 hover:bg-red-500/10 disabled:opacity-50">
              Supprimer l&apos;article
            </button>
          )}
        </aside>
      </div>

      <div className="sticky bottom-0 z-30 flex flex-wrap items-center gap-3 border border-line bg-ink/95 px-4 py-3 backdrop-blur">
        <p role={message?.error ? "alert" : "status"} className={`min-w-0 flex-1 text-sm ${message ? (message.error ? "text-red-300" : "text-emerald-400") : "text-mist"}`}>
          {message?.text ?? (dirty ? "Modifications non enregistrées." : "Tout est enregistré.")}
        </p>
        <button type="button" disabled={pending} onClick={() => save("draft")} className="min-h-11 border border-line px-4 text-xs uppercase tracking-wider text-bone hover:border-bone/50 disabled:opacity-50">
          {post.status === "published" ? "Repasser en brouillon" : "Enregistrer le brouillon"}
        </button>
        <button type="button" disabled={pending} onClick={() => save("published")} className="min-h-11 bg-gold px-5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-bone disabled:opacity-50">
          {pending ? "Enregistrement…" : post.status === "published" ? "Mettre à jour" : scheduled || (post.publishedAt && new Date(post.publishedAt) > new Date()) ? "Programmer" : "Publier"}
        </button>
      </div>
    </div>
  );
}
