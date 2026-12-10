import { z } from "zod";

export const FORMATION_STATUSES = ["draft", "published", "archived"] as const;
export const LEVELS = ["tous_niveaux", "debutant", "intermediaire", "avance"] as const;

export const slugSchema = z
  .string({ error: "L'identifiant d'URL est requis" })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lettres minuscules, chiffres et tirets uniquement (ex. preparation-physique)")
  .max(60, "60 caractères maximum");

/** URL déjà prises par des pages du site : une formation à ce slug serait inaccessible. */
export const RESERVED_SLUGS = new Set([
  "admin", "api", "contact", "cookies", "formations", "login", "logout", "mentions-legales", "mon-espace",
  "historique", "planning", "fitness-academy", "tunisian-security-academy", "reglement-interieur", "paiement", "politique-de-confidentialite", "register", "securite", "trouver-ma-formation", "uploads",
  "sitemap.xml", "robots.txt", "blog",
]);

/** Slug d'une formation créée ou modifiée : format valide et non réservé. */
export const formationSlugSchema = slugSchema.refine((slug) => !RESERVED_SLUGS.has(slug), "Cette URL est déjà utilisée par une page du site");

const line = (max: number) => z.string().trim().min(1).max(max, `${max} caractères maximum par ligne`);
/** Liste de lignes de texte (objectifs, prérequis…). Les lignes vides sont ignorées. */
const lines = (maxItems: number, maxLength = 300) =>
  z
    .array(z.string().trim().max(maxLength, `${maxLength} caractères maximum par ligne`))
    .transform((list) => list.filter(Boolean))
    .pipe(z.array(line(maxLength)).max(maxItems, `${maxItems} éléments maximum`));

/** Chemin local (/pics/…, /uploads/…) ou URL https. */
const mediaUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^\/(?!\/)[\w\-./%]+$/.test(v) || /^https:\/\/\S+$/.test(v), "Chemin (/uploads/…) ou URL https attendu");

/** Académies, vidéos et liens, partagés avec l'historique et l'équipe. */
export const academySchema = z.enum(["fitness", "tsa"], { error: "Académie invalide" });
export const videosSchema = z
  .array(z.object({
    url: z.string().trim().max(500).refine((v) => /^\/(?!\/)\S/.test(v) || /^https:\/\/\S+$/.test(v), "Lien https:// ou chemin /… attendu"),
    title: z.string().trim().max(160).default(""),
    layout: z.enum(["portrait", "square", "landscape"]).default("portrait"),
  }))
  .max(20, "20 vidéos maximum");
export const optionalLink = z.string().trim().max(1000).refine((v) => v === "" || /^https?:\/\/\S+$/.test(v) || /^\/(?!\/)\S*$/.test(v), "Lien https:// ou chemin /… attendu");

const formationTranslation = z.object({
  name: z.string().trim().max(80),
  headline: z.string().trim().max(160),
  summary: z.string().trim().max(600),
  durationLabel: z.string().trim().max(60),
  location: z.string().trim().max(120),
  practical: z.string().trim().max(1500),
  intro: lines(6, 1200),
  objectives: lines(20),
  prerequisites: lines(20),
  audience: lines(20),
  careers: lines(20),
  modules: z.array(z.object({ title: line(80), text: z.string().trim().max(400) })).max(30),
  facts: z.array(z.object({ label: line(40), value: line(60) })).max(6),
}).partial();

const formationFields = {
  academy: academySchema,
  location: z.string().trim().max(120, "120 caractères maximum"),
  practical: z.string().trim().max(1500, "1500 caractères maximum"),
  contactPhone: z.string().trim().max(30, "30 caractères maximum").regex(/^[+\d\s().-]*$/, "Numéro invalide"),
  sourceUrl: optionalLink,
  coverIsPoster: z.boolean(),
  videos: videosSchema,
  translations: z.object({ en: formationTranslation, ar: formationTranslation }).partial(),
  /** Formateurs présentés sur la page (identifiants). */
  trainerIds: z.array(z.number().int().positive()).max(30),
  slug: formationSlugSchema,
  name: z.string({ error: "Le nom est requis" }).trim().min(2, "2 caractères minimum").max(80, "80 caractères maximum"),
  headline: z.string().trim().max(160, "160 caractères maximum"),
  summary: z.string().trim().max(600, "600 caractères maximum"),
  durationLabel: z.string().trim().max(60, "60 caractères maximum").nullable(),
  priceTnd: z.number({ error: "Prix invalide" }).nonnegative("Le prix ne peut pas être négatif").max(1_000_000).nullable(),
  status: z.enum(FORMATION_STATUSES, { error: "Statut invalide" }),
  position: z.number().int().min(0).max(9999),
  level: z.enum(LEVELS, { error: "Niveau invalide" }).nullable(),
  intro: lines(6, 1200),
  objectives: lines(20),
  prerequisites: lines(20),
  audience: lines(20),
  careers: lines(20),
  modules: z.array(z.object({ title: line(80), text: z.string().trim().max(400) })).max(30, "30 modules maximum"),
  facts: z.array(z.object({ label: line(40), value: line(60) })).max(6, "6 chiffres clés maximum"),
  coverUrl: mediaUrl.or(z.literal("")).nullable(),
  galleryUrls: z.array(mediaUrl).max(30, "30 images maximum"),
  accent: z.enum(["gold", "pilates", "football", "personal", "intervention", "k9", "protection"]),
  /** Date unique de la prochaine session (AAAA-MM-JJ), ou null si elle n'est pas encore fixée. */
  nextSessionDate: z.iso.date("Date invalide (AAAA-MM-JJ)").transform((v) => new Date(`${v}T00:00:00Z`)).nullable(),
};

const base = z.object(formationFields);

/** Création : seuls le slug et le nom sont obligatoires. Par défaut : brouillon, placé après les autres. */
export const createFormationSchema = base.partial().required({ slug: true, name: true }).transform((v) => ({
  headline: "",
  summary: "",
  durationLabel: null,
  priceTnd: null,
  status: "draft" as const,
  level: null,
  intro: [],
  objectives: [],
  prerequisites: [],
  audience: [],
  careers: [],
  modules: [],
  facts: [],
  coverUrl: null,
  ...v,
}));

/** Mise à jour partielle : seuls les champs envoyés sont modifiés. */
export const updateFormationSchema = base.partial().refine((v) => Object.keys(v).length > 0, "Aucune modification envoyée");

export const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });
export const slugParamsSchema = z.object({ slug: slugSchema });
export const adminListQuerySchema = z.object({ status: z.enum(FORMATION_STATUSES).optional() });

export type CreateFormationInput = z.infer<typeof createFormationSchema>;
export type UpdateFormationInput = z.infer<typeof updateFormationSchema>;
