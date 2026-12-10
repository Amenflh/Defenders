import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { requirePermission } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { academySchema, optionalLink, slugSchema } from "../formations/formations.schemas.js";

/**
 * Blog : articles en Markdown (français, traduits en anglais et en arabe). Le site ne voit que les articles publiés
 * dont la date est passée ; une date future programme l'article.
 */

const translation = z.object({
  title: z.string().trim().max(200),
  excerpt: z.string().trim().max(500),
  content: z.string().max(100_000),
  coverAlt: z.string().trim().max(200),
  seoTitle: z.string().trim().max(120),
  seoDescription: z.string().trim().max(320),
}).partial();

const fields = {
  slug: slugSchema,
  status: z.enum(["draft", "published"]),
  title: z.string({ error: "Le titre est requis" }).trim().min(3, "3 caractères minimum").max(200, "200 caractères maximum"),
  excerpt: z.string().trim().max(500, "500 caractères maximum"),
  content: z.string().max(100_000, "Article trop long"),
  coverUrl: optionalLink,
  coverAlt: z.string().trim().max(200),
  category: z.string().trim().max(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).transform((list) => [...new Set(list)]),
  authorName: z.string().trim().max(120),
  seoTitle: z.string().trim().max(120),
  seoDescription: z.string().trim().max(320),
  translations: z.object({ en: translation, ar: translation }).partial(),
  academy: z.union([z.null(), academySchema]),
  formationId: z.number().int().positive().nullable(),
  featured: z.boolean(),
  publishedAt: z.union([z.null(), z.iso.datetime({ offset: true, error: "Date invalide" })]).transform((v) => (v ? new Date(v) : null)),
};
const createSchema = z.object(fields).partial().required({ slug: true, title: true });
const updateSchema = z.object(fields).partial().refine((v) => Object.keys(v).length > 0, "Aucune modification envoyée");
const idParams = z.object({ id: z.coerce.number().int().positive() });
const slugParams = z.object({ slug: slugSchema });
const listQuery = z.object({
  category: z.string().trim().max(60).optional(),
  tag: z.string().trim().max(40).optional(),
  academy: academySchema.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().refine((n) => [6, 9, 12, 24].includes(n)).default(9),
});

const notFound = () => new NotFoundError("Article introuvable");
const badQuery = () => new BadRequestError("Paramètres de recherche invalides");

type Body = z.infer<typeof updateSchema>;
/** Publier sans date : en ligne tout de suite. */
const toData = (input: Body, current?: { publishedAt: Date | null }) => ({
  ...input,
  ...(input.tags ? { tags: input.tags as Prisma.InputJsonValue } : {}),
  ...(input.translations ? { translations: input.translations as Prisma.InputJsonValue } : {}),
  // Publié avec une date vide (« maintenant ») : une date passée est gardée, sinon maintenant ; jamais publié sans date (= invisible).
  ...(input.status === "published" && !input.publishedAt
    ? input.publishedAt === undefined
      ? current?.publishedAt ? {} : { publishedAt: new Date() } // depuis la liste : une programmation reste programmée
      : { publishedAt: current?.publishedAt && current.publishedAt <= new Date() ? current.publishedAt : new Date() }
    : {}),
});

const unique = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictError("Cette adresse (URL) est déjà utilisée par un autre article");
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") throw new BadRequestError("Formation liée introuvable");
    throw err;
  }
};

/** Visible sur le site : publié et date passée. */
const live = (): Prisma.BlogPostWhereInput => ({ status: "published", publishedAt: { lte: new Date() } });
const listFields = {
  id: true, slug: true, title: true, excerpt: true, coverUrl: true, coverAlt: true, category: true, tags: true, authorName: true,
  translations: true, academy: true, featured: true, publishedAt: true, updatedAt: true, content: true,
} satisfies Prisma.BlogPostSelect;

/** Minutes de lecture (≈ 200 mots / minute), calculées sur le texte français. */
const readingMinutes = (content: string) => Math.max(1, Math.round(content.split(/\s+/).filter(Boolean).length / 200));
/** Liste : le contenu ne sert qu'au temps de lecture, il n'est pas renvoyé (les traductions perdent aussi le leur). */
const toCard = ({ content, translations, ...row }: Prisma.BlogPostGetPayload<{ select: typeof listFields }>) => ({
  ...row,
  readingMinutes: readingMinutes(content),
  translations: Object.fromEntries(Object.entries((translations ?? {}) as Record<string, Record<string, unknown>>).map(([locale, { content: _c, ...rest }]) => [locale, rest])),
});

// ---------------------------------------------------------------- Public (/api/blog)

export const publicBlogRoutes = Router();

publicBlogRoutes.get("/", validate({ query: listQuery }, badQuery), async (req, res) => {
  const { category, tag, academy, q, page, limit } = req.valid.query as z.infer<typeof listQuery>;
  const where: Prisma.BlogPostWhereInput = {
    ...live(),
    ...(category ? { category } : {}),
    ...(academy ? { academy } : {}),
    ...(tag ? { tags: { array_contains: [tag] } } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { excerpt: { contains: q, mode: "insensitive" } }, { content: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [total, rows, categories, featured] = await Promise.all([
    prisma.blogPost.count({ where }),
    prisma.blogPost.findMany({ where, select: listFields, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.blogPost.groupBy({ by: ["category"], where: { ...live(), category: { not: "" } }, _count: { _all: true }, orderBy: { category: "asc" } }),
    prisma.blogPost.findFirst({ where: { ...live(), featured: true }, select: listFields, orderBy: { publishedAt: "desc" } }),
  ]);
  res.json({
    posts: rows.map(toCard),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    categories: categories.map((c) => ({ name: c.category, count: c._count._all })),
    featured: featured ? toCard(featured) : null,
  });
});

/** Adresses pour le sitemap et le flux RSS. */
publicBlogRoutes.get("/index", async (_req, res) => {
  const rows = await prisma.blogPost.findMany({ where: live(), select: listFields, orderBy: { publishedAt: "desc" }, take: 1000 });
  res.json({ posts: rows.map(toCard) });
});

publicBlogRoutes.get("/:slug", validate({ params: slugParams }, notFound), async (req, res) => {
  const { slug } = req.valid.params as { slug: string };
  const post = await prisma.blogPost.findFirst({
    where: { slug, ...live() },
    include: { formation: { select: { id: true, slug: true, name: true, headline: true, summary: true, coverUrl: true, academy: true, status: true, translations: true } } },
  });
  if (!post) throw notFound();
  const related = await prisma.blogPost.findMany({
    where: { ...live(), id: { not: post.id }, ...(post.category ? { OR: [{ category: post.category }, { academy: post.academy }] } : {}) },
    select: listFields,
    orderBy: { publishedAt: "desc" },
    take: 3,
  });
  const { formation, views: _views, status: _status, createdAt: _createdAt, ...rest } = post;
  res.json({
    post: { ...rest, readingMinutes: readingMinutes(post.content), formation: formation?.status === "published" ? formation : null },
    related: related.map(toCard),
  });
});

/** Lecture comptée une fois par visite (le navigateur évite les doublons) ; limité par IP. */
const viewLimiter = rateLimit({ standardHeaders: "draft-8", legacyHeaders: false, windowMs: 15 * 60_000, limit: 60, message: { error: "Trop de requêtes" } });
publicBlogRoutes.post("/:slug/view", viewLimiter, validate({ params: slugParams }, notFound), async (req, res) => {
  const { slug } = req.valid.params as { slug: string };
  const { count } = await prisma.blogPost.updateMany({ where: { slug, ...live() }, data: { views: { increment: 1 } } });
  if (!count) throw notFound();
  res.status(204).end();
});

// ---------------------------------------------------------------- Admin (/api/admin/blog)

export const adminBlogRoutes = Router();
adminBlogRoutes.use(requirePermission("contenu"));

adminBlogRoutes.get("/", async (_req, res) => {
  const rows = await prisma.blogPost.findMany({
    select: { id: true, slug: true, title: true, status: true, category: true, coverUrl: true, featured: true, views: true, publishedAt: true, updatedAt: true, translations: true, seoDescription: true, excerpt: true },
    orderBy: [{ updatedAt: "desc" }],
  });
  res.json({ posts: rows });
});

adminBlogRoutes.get("/:id", validate({ params: idParams }, notFound), async (req, res) => {
  const post = await prisma.blogPost.findUnique({ where: { id: (req.valid.params as { id: number }).id } });
  if (!post) throw notFound();
  res.json({ post });
});

adminBlogRoutes.post("/", validate({ body: createSchema }), async (req, res) => {
  const data = toData(req.valid.body as Body) as Prisma.BlogPostUncheckedCreateInput;
  res.status(201).json({ post: await unique(() => prisma.blogPost.create({ data })) });
});

adminBlogRoutes.patch("/:id", validate({ params: idParams }, notFound), validate({ body: updateSchema }), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const current = await prisma.blogPost.findUnique({ where: { id }, select: { publishedAt: true } });
  if (!current) throw notFound();
  const data = toData(req.valid.body as Body, current) as Prisma.BlogPostUncheckedUpdateInput;
  res.json({ post: await unique(() => prisma.blogPost.update({ where: { id }, data })) });
});

adminBlogRoutes.delete("/:id", validate({ params: idParams }, notFound), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  if (!(await prisma.blogPost.count({ where: { id } }))) throw notFound();
  await prisma.blogPost.delete({ where: { id } });
  res.status(204).end();
});
