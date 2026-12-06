import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { BLOB_KINDS, type BlobKind } from "../../blobKinds";

/**
 * POST /admin/medias/blob — délivre au navigateur d'un admin un jeton d'envoi direct vers Vercel Blob
 * (production sur Vercel : les requêtes y sont limitées à 4,5 Mo, les vidéos ne peuvent pas transiter par le serveur).
 * Le jeton n'autorise qu'un fichier, des formats et une taille précis ; l'API revérifie ensuite son contenu réel
 * (signature binaire) avant de l'enregistrer, et le supprime s'il n'est pas conforme.
 */
export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ error: "Stockage Vercel Blob non configuré" }, { status: 404 });

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return Response.json({ error: "Requête invalide" }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const user = await getCurrentUser();
        if (!user || user === "unavailable" || !(can(user, "contenu") || can(user, "ressources") || can(user, "parametres"))) throw new Error("Authentification requise");
        const kind = clientPayload as BlobKind;
        const rule = BLOB_KINDS[kind];
        if (!rule || !pathname.startsWith(`${rule.folder}/`)) throw new Error("Type de média invalide");
        return {
          allowedContentTypes: [...rule.types],
          maximumSizeInBytes: rule.maxMb * 1024 * 1024,
          addRandomSuffix: true,
          // Noms aléatoires et définitifs : cache long.
          cacheControlMaxAge: 31_536_000,
        };
      },
    });
    return Response.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Envoi refusé";
    return Response.json({ error: message }, { status: message === "Authentification requise" ? 401 : 400 });
  }
}
