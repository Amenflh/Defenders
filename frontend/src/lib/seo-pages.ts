import type { Locale } from "./i18n/config";
import type { Dictionary } from "./i18n/dictionaries";

/** Pages publiques dont le titre et la description Google se règlent dans admin › SEO. */
export const SEO_PAGES = [
  { key: "home", label: "Accueil", path: "" },
  { key: "fitness", label: "Fitness Academy", path: "/fitness-academy" },
  { key: "tsa", label: "Tunisian Security Academy", path: "/tunisian-security-academy" },
  { key: "formations", label: "Toutes les formations", path: "/formations" },
  { key: "quiz", label: "Trouver ma formation", path: "/trouver-ma-formation" },
  { key: "planning", label: "Planning", path: "/planning" },
  { key: "historique", label: "Historique", path: "/historique" },
  { key: "blog", label: "Blog", path: "/blog" },
  { key: "contact", label: "Contact", path: "/contact" },
  { key: "mentions", label: "Mentions légales", path: "/mentions-legales" },
  { key: "privacy", label: "Politique de confidentialité", path: "/politique-de-confidentialite" },
  { key: "cookies", label: "Cookies", path: "/cookies" },
  { key: "rules", label: "Règlement intérieur", path: "/reglement-interieur" },
] as const;

export type SeoPageKey = (typeof SEO_PAGES)[number]["key"];
export type SeoText = { title?: string; description?: string };

/** Réglage « seo » (site_settings) : un champ vide reprend le texte par défaut du site. */
export type SeoSettings = {
  /** Code de Google Search Console (balise HTML) : la valeur de content="…" ou la balise entière. */
  googleVerification?: string;
  bingVerification?: string;
  /** Image affichée quand une page est partagée (Facebook, WhatsApp…). */
  shareImage?: string;
  /** Cache tout le site aux moteurs de recherche (site en test). */
  noindex?: boolean;
  pages?: Partial<Record<SeoPageKey, Partial<Record<Locale, SeoText>>>>;
  /** Titre et description Google propres à une formation (clé : identifiant de la formation). */
  formations?: Record<string, Partial<Record<Locale, SeoText>>>;
  /** false : les robots des assistants IA (ChatGPT, Claude, Perplexity, Gemini…) ne lisent plus le site. */
  aiCrawlers?: boolean;
  /** Présentation de l'académie pour les assistants IA (début de /llms.txt). */
  aiSummary?: string;
};

/** Robots des assistants IA, autorisés par défaut (le site peut alors être cité dans leurs réponses). */
export const AI_CRAWLERS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"] as const;

/** Longueurs conseillées par Google (au-delà, le texte est coupé dans les résultats). */
export const SEO_LIMITS = { title: 60, description: 160, descriptionMin: 70 } as const;

/** Accepte le code seul ou la balise entière copiée depuis Search Console / Bing. */
export function verificationCode(value: unknown): string {
  if (typeof value !== "string") return "";
  const fromTag = value.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
  const code = (fromTag ?? value).trim();
  return /^[\w.-]{1,200}$/.test(code) ? code : "";
}

/** Titre d'image inutile pour Google : vide, ou simple nom de fichier (IMG_1234.jpg…). */
export function isWeakAlt(title: string): boolean {
  const value = title.trim();
  return value.length < 4 || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(value) || /^(img|dsc|pxl|photo|image|whatsapp image)[\s_-]*[\d\s_-]+/i.test(value);
}

/** Image de partage valide (chemin du site ou https), sinon rien. */
export const shareImageUrl = (value: unknown): string =>
  typeof value === "string" && (/^\/(?!\/)\S+$/.test(value) || /^https:\/\/\S+$/.test(value)) ? value : "";

/** Titre et description par défaut d'une page (textes du site), repris quand rien n'est saisi dans admin › SEO. */
export function seoFallback(key: SeoPageKey, t: Dictionary, home: { title: string; description: string }): { title: string; description: string } {
  const legal = t.pages.legal;
  switch (key) {
    case "home": return home;
    case "fitness": return { title: t.pages.fitnessAcademy.title, description: t.pages.fitnessAcademy.metaDescription };
    case "tsa": return { title: t.pages.akAcademy.title, description: t.pages.akAcademy.metaDescription };
    case "formations": return { title: t.pages.formationsList.title, description: t.pages.formationsList.metaDescription };
    case "quiz": return { title: t.pages.quiz.title, description: t.pages.quiz.metaDescription };
    case "planning": return { title: t.planning.title, description: t.planning.intro };
    case "historique": return { title: t.history.metaTitle, description: t.history.intro };
    case "blog": return { title: t.blog.title, description: t.blog.metaDescription };
    case "contact": return { title: t.contact.title, description: t.contact.intro };
    case "mentions": return { title: legal.mentions.title, description: legal.mentions.description };
    case "privacy": return { title: legal.privacy.title, description: legal.privacy.description };
    case "cookies": return { title: legal.cookies.title, description: legal.cookies.description };
    case "rules": return { title: t.internalRules.title, description: t.internalRules.description };
  }
}
