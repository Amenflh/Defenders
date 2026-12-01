/**
 * Envois directs vers Vercel Blob (production) : dossier, formats et taille maximale par type d'envoi.
 * Partagé par la route qui délivre les jetons (/admin/medias/blob) et le navigateur (sendAdminFile.ts).
 * Les mêmes limites sont revérifiées par l'API sur le contenu réel du fichier.
 */
export const BLOB_KINDS = {
  image: { folder: "media/images", types: ["image/jpeg", "image/png", "image/webp"], maxMb: 5 },
  video: { folder: "media/videos", types: ["video/mp4", "video/webm"], maxMb: 100 },
  cms: { folder: "cms", types: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"], maxMb: 25 },
  resource: { folder: "resources", types: ["application/pdf", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"], maxMb: 100 },
} as const;

export type BlobKind = keyof typeof BLOB_KINDS;
