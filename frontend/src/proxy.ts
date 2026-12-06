import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_HEADER, PREVIEW_PARAM } from "@/lib/preview/config";
import { TEAM_LOGIN_ROUTE, teamLoginPath } from "@/lib/team-login";

const SESSION_COOKIE = "dfa_session";
/** Pages privées réservées aux comptes. Toutes les autres pages restent publiques. */
const PRIVATE_PATHS = ["/admin", "/mon-espace"];

/**
 * Vérification « optimiste » : sans cookie de session, l'espace client renvoie vers /login.
 * La validité réelle de la session est vérifiée côté serveur (layouts admin et espace client).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPrivate = PRIVATE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const hasSession = request.cookies.has(SESSION_COOKIE);

  // Connexion de l'équipe à une adresse secrète (TEAM_LOGIN_PATH) : servie par la route interne,
  // qui répond alors « introuvable » à son adresse d'origine (connue, le dépôt étant public).
  const teamPath = teamLoginPath(process.env.TEAM_LOGIN_PATH);
  if (teamPath !== TEAM_LOGIN_ROUTE) {
    if (pathname === teamPath) {
      const url = request.nextUrl.clone();
      url.pathname = TEAM_LOGIN_ROUTE;
      return NextResponse.rewrite(url);
    }
    if (pathname === TEAM_LOGIN_ROUTE) {
      const url = request.nextUrl.clone();
      url.pathname = "/introuvable-equipe";
      return NextResponse.rewrite(url);
    }
  }

  // L'admin n'est pas redirigé : sans compte de l'équipe, son layout répond « page introuvable »,
  // pour ne jamais indiquer l'adresse de connexion de l'équipe.
  if (isPrivate && !hasSession && !pathname.startsWith("/admin")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  // Aperçu de l'admin (?apercu=…) : transmis aux pages par un en-tête, jamais accepté tel quel du navigateur.
  // Les pages vérifient ensuite que la session est bien celle d'un administrateur.
  const headers = new Headers(request.headers);
  headers.delete(PREVIEW_HEADER);
  const preview = request.nextUrl.searchParams.get(PREVIEW_PARAM);
  if (preview && hasSession && !isPrivate) headers.set(PREVIEW_HEADER, preview);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Exclut les fichiers statiques, l'optimisation d'images et les médias du dossier public
  // (sinon la vidéo de l'écran de connexion serait elle-même redirigée vers /login),
  // ainsi que l'envoi de médias (le proxy mettrait en mémoire les fichiers de plus de 10 Mo ;
  // la route vérifie elle-même la session).
  matcher: ["/((?!_next/static|_next/image|pics/|videos/|uploads/|admin/medias/upload|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:png|jpe?g|svg|webp|avif|ico|mp4|webm)$).*)"],
};
