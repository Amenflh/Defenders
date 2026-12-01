import { upload } from "@vercel/blob/client";
import { BLOB_KINDS, type BlobKind } from "./blobKinds";

/**
 * Vrai en production sur Vercel (variable fixée au build) : les fichiers de l'admin partent directement
 * du navigateur vers Vercel Blob, au lieu de transiter par le serveur (limité à 4,5 Mo par requête).
 * Faux en local et dans Docker : envoi multipart classique vers /admin/medias/upload.
 */
export const blobUploads = process.env.NEXT_PUBLIC_BLOB_UPLOADS === "true";

export type SendResult = { status: number; body: { error?: string; errors?: Record<string, string[]>; [key: string]: unknown } | null };

/** Nom de fichier sûr pour le chemin du blob (l'API lui ajoute un suffixe aléatoire). */
function safeName(name: string): string {
  const cleaned = name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned.slice(-80) || "fichier";
}

/**
 * Dépose le fichier sur Vercel Blob (jeton délivré par /admin/medias/blob), puis l'enregistre auprès de l'API
 * via /admin/medias/upload (JSON : adresse du fichier + champs du formulaire). L'API vérifie son contenu réel.
 */
export async function sendViaBlob(kind: BlobKind, file: File, fields: Record<string, string>, onProgress?: (percent: number) => void): Promise<SendResult> {
  let blobUrl: string;
  try {
    const blob = await upload(`${BLOB_KINDS[kind].folder}/${safeName(file.name)}`, file, {
      access: "public",
      handleUploadUrl: "/admin/medias/blob",
      clientPayload: kind,
      contentType: file.type || undefined,
      multipart: file.size > 20 * 1024 * 1024,
      onUploadProgress: (e) => onProgress?.(Math.round(e.percentage)),
    });
    blobUrl = blob.url;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (/Authentification requise/.test(message)) return { status: 401, body: { error: "Authentification requise" } };
    if (/content type|file too large|size/i.test(message)) return { status: 422, body: { error: `Format ou taille refusés (${BLOB_KINDS[kind].maxMb} Mo maximum).` } };
    return { status: 0, body: { error: "Envoi interrompu (connexion perdue). Réessayez." } };
  }

  try {
    const res = await fetch(`/admin/medias/upload?type=${kind}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...fields, blobUrl, originalName: file.name }),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: 0, body: { error: "Connexion interrompue pendant l'enregistrement." } };
  }
}

/** Champs texte d'un formulaire (sans les fichiers), pour l'envoi JSON. */
export function textFields(data: FormData): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [key, value] of data) if (typeof value === "string") fields[key] = value;
  return fields;
}
