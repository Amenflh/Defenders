import type { MediaType, Prisma } from "../../generated/prisma/client.js";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import type { BlobUpload } from "../../lib/blob.js";
import { deleteStoredFile, storeBlob, storeFile, type UploadKind } from "./media.files.js";
import type { LinkMediaInput, ListQuery, UpdateMediaInput, UploadFields } from "./media.schemas.js";

const select = {
  id: true,
  type: true,
  url: true,
  title: true,
  category: true,
  academy: true,
  position: true,
  layout: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
  formation: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.MediaSelect;

async function assertFormation(formationId: number | null | undefined) {
  if (formationId == null) return;
  if (!(await prisma.formation.count({ where: { id: formationId } }))) {
    throw new ValidationError({ formationId: ["Formation inconnue"] });
  }
}

/** Range le fichier vérifié et l'enregistre en base, associé à une formation et/ou une catégorie de galerie. */
export async function upload(kind: UploadKind, file: Express.Multer.File, fields: UploadFields) {
  await assertFormation(fields.formationId);
  return save(kind, await storeFile(kind, file), file.originalname, fields);
}

/** Même chose pour un fichier déjà déposé sur Vercel Blob par le navigateur. */
export async function uploadBlob(kind: UploadKind, blob: BlobUpload, fields: UploadFields) {
  await assertFormation(fields.formationId);
  return save(kind, await storeBlob(kind, blob), blob.originalName || "Média", fields);
}

async function save(kind: UploadKind, stored: { storageKey: string; url: string; mimeType: string; sizeBytes: number }, originalName: string, fields: UploadFields) {
  try {
    return await prisma.media.create({
      data: {
        type: kind as MediaType,
        ...stored,
        title: fields.title || originalName.slice(0, 120),
        category: fields.category,
        formationId: fields.formationId,
        academy: fields.academy,
        position: fields.position,
      },
      select,
    });
  } catch (err) {
    await deleteStoredFile(stored.storageKey);
    throw err;
  }
}

/** Enregistre un média déjà hébergé (aucun fichier stocké : sa suppression ne touche pas au disque). */
export async function link(input: LinkMediaInput) {
  await assertFormation(input.formationId);
  return prisma.media.create({ data: { ...input, type: input.type as MediaType }, select });
}

/** Liste des médias, filtrable par type, catégorie et formation (galerie publique #18 ou admin). */
export function list(query: ListQuery, { publicOnly }: { publicOnly: boolean }) {
  return prisma.media.findMany({
    where: {
      ...(query.type ? { type: query.type } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.formation ? { formation: { slug: query.formation } } : {}),
      ...(query.academy ? { AND: [{ OR: [{ academy: query.academy }, { academy: null }] }] } : {}),
      // Côté public : pas de média rattaché à une formation brouillon ou archivée.
      ...(publicOnly ? { OR: [{ formationId: null }, { formation: { status: "published" as const } }] } : {}),
    },
    orderBy: [{ position: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    take: 500,
    select,
  });
}

export async function update(id: number, input: UpdateMediaInput) {
  const current = await prisma.media.findUnique({ where: { id }, select: { url: true, storageKey: true } });
  if (!current) throw new NotFoundError("Média introuvable");
  await assertFormation(input.formationId);
  const replaced = input.url !== undefined && input.url !== current.url;
  // Fichier remplacé : sa taille et son type ne sont plus connus, l'ancien fichier est effacé.
  const updated = await prisma.media.update({ where: { id }, data: { ...input, ...(replaced ? { storageKey: null, mimeType: "", sizeBytes: 0 } : {}) }, select });
  if (replaced && current.storageKey) await deleteStoredFile(current.storageKey);
  return updated;
}

/**
 * Supprime le média et son fichier. Si le fichier disparaît, une formation qui l'utilisait comme visuel reprend
 * le visuel par défaut ; retirer un simple lien (image du site, vidéo Facebook) ne touche pas aux formations.
 */
export async function remove(id: number) {
  const media = await prisma.media.findUnique({ where: { id }, select: { url: true, storageKey: true } });
  if (!media) throw new NotFoundError("Média introuvable");
  await prisma.$transaction([
    ...(media.storageKey ? [prisma.formation.updateMany({ where: { coverUrl: media.url }, data: { coverUrl: null } })] : []),
    prisma.media.delete({ where: { id } }),
  ]);
  if (media.storageKey) await deleteStoredFile(media.storageKey);
}
