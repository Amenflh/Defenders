import { ACADEMY_NAME, ACADEMY_PATH, formationHref } from "@/lib/academies";
import { blogHref, getBlogIndex } from "@/lib/blog";
import { getFormations } from "@/lib/formations";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { getSeoSettings, siteUrl } from "@/lib/seo";
import { brandIdentity, getContacts, getSiteSettings, settingText } from "@/lib/settings";

/**
 * /llms.txt : fiche de l'académie pour les assistants IA (ChatGPT, Claude, Perplexity…), en Markdown.
 * Générée à chaque visite depuis les formations publiées et les coordonnées de l'admin.
 */
export async function GET() {
  const [settings, seo, contacts, formations, posts] = await Promise.all([getSiteSettings(), getSeoSettings(), getContacts(), getFormations(), getBlogIndex()]);
  if (seo.noindex || seo.aiCrawlers === false) return new Response("Not found", { status: 404 });
  const t = dictionaries.fr;
  const base = siteUrl();
  const { siteName } = brandIdentity(settings);
  const intro = seo.aiSummary?.trim() || settingText(settings, "heroDescription") || t.home.heroDescription;
  const line = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

  const formationLines = (formations ?? []).map((f) => {
    const details = [f.durationLabel, f.priceTnd ? `${f.priceTnd} TND` : "", f.nextSessionDate ? `prochaine session : ${f.nextSessionDate}` : ""].filter(Boolean).join(" · ");
    return `- [${line(f.name)}](${base}${formationHref(f)}) (${ACADEMY_NAME[f.academy]}) : ${line(f.summary || f.headline)}${details ? ` — ${details}` : ""}`;
  });

  const body = [
    `# ${siteName}`,
    "",
    `> ${line(intro)}`,
    "",
    "Centre de formation certifiante en Tunisie (Hammamet) : métiers du sport et du coaching (Defenders Fitness Academy) et métiers de la sécurité (Tunisian Security Academy). Site disponible en français, arabe et anglais.",
    "",
    "## Académies",
    "",
    ...(["fitness", "tsa"] as const).map((a) => `- [${ACADEMY_NAME[a]}](${base}${ACADEMY_PATH[a]})`),
    "",
    "## Formations",
    "",
    ...(formationLines.length ? formationLines : ["- Liste des formations : " + `${base}/formations`]),
    "",
    ...(posts.length ? ["## Articles du blog", "", ...posts.slice(0, 30).map((p) => `- [${line(p.title)}](${base}${blogHref(p)})${p.excerpt ? ` : ${line(p.excerpt)}` : ""}`), ""] : []),
    "## Pages utiles",
    "",
    `- [Toutes les formations](${base}/formations)`,
    `- [Trouver ma formation (questionnaire)](${base}/trouver-ma-formation)`,
    `- [Planning](${base}/planning)`,
    `- [Historique des sessions](${base}/historique)`,
    `- [Blog](${base}/blog)`,
    `- [Contact et inscription](${base}/contact)`,
    "",
    "## Contact",
    "",
    `- Téléphone : ${contacts.phone.label}`,
    `- E-mail : ${contacts.email.label}`,
    `- Adresse : ${contacts.address.lines.join(", ")}`,
    "",
  ].join("\n");

  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
