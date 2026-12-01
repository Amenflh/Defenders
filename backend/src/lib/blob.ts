import { del, head } from "@vercel/blob";
import { z } from "zod";
import { ValidationError } from "./errors.js";

/**
 * Stockage des fichiers téléversés sur Vercel Blob (production sur Vercel : le disque y est éphémère).
 * Le navigateur envoie le fichier directement à Vercel Blob (jeton délivré par le frontend à un admin),
 * puis l'API reçoit seulement l'adresse du fichier : elle vérifie qu'il est bien dans NOTRE magasin
 * et lit sa signature binaire avant de l'enregistrer. Fichier non conforme → supprimé.
 * Sans BLOB_READ_WRITE_TOKEN (développement, Docker) : fichiers sur disque, comme avant.
 */
export const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** Identifiant du magasin, lu dans le jeton : vercel_blob_rw_<storeId>_<secret>. */
function storeId(): string {
  return (process.env.BLOB_READ_WRITE_TOKEN ?? "").split("_")[3]?.toLowerCase() ?? "";
}

/** Vrai si l'adresse désigne un fichier de notre magasin Vercel Blob (jamais un site quelconque). */
export function isOwnBlobUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const id = storeId();
    return url.protocol === "https:" && id !== "" && url.hostname === `${id}.public.blob.vercel-storage.com`;
  } catch {
    return false;
  }
}

/** Corps JSON envoyé après un dépôt direct sur Vercel Blob (à la place du multipart). */
export const blobUploadSchema = z.object({
  blobUrl: z.string().trim().max(1000),
  originalName: z.string().trim().max(200).optional().default(""),
});
export type BlobUpload = z.infer<typeof blobUploadSchema>;

/** Taille et 16 premiers octets d'un fichier du magasin (assez pour reconnaître son format). */
export async function inspectBlob(url: string): Promise<{ head: Buffer; size: number }> {
  if (!isOwnBlobUrl(url)) throw new ValidationError({ file: ["Fichier introuvable dans le stockage du site"] });
  const meta = await head(url).catch(() => null);
  if (!meta) throw new ValidationError({ file: ["Fichier introuvable dans le stockage du site"] });
  const res = await fetch(url, { headers: { range: "bytes=0-15" }, cache: "no-store" });
  if (!res.ok) throw new ValidationError({ file: ["Fichier illisible dans le stockage du site"] });
  return { head: Buffer.from(await res.arrayBuffer()).subarray(0, 16), size: meta.size };
}

/** Supprime un fichier du magasin (silencieux s'il n'existe plus ou n'est pas à nous). */
export async function deleteBlob(url: string): Promise<void> {
  if (!isOwnBlobUrl(url)) return;
  await del(url).catch((err) => console.error("[blob] suppression impossible", url, err instanceof Error ? err.message : err));
}
