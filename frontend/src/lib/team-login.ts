/** Route interne de la page de connexion de l'équipe. */
export const TEAM_LOGIN_ROUTE = "/espace-equipe";

/** Adresse publique de la page de l'équipe : TEAM_LOGIN_PATH si valide (« /lettres-chiffres-tirets », 6 caractères ou plus), sinon la route interne. */
export function teamLoginPath(value: string | undefined): string {
  const path = value?.trim().replace(/\/+$/, "");
  return path && /^\/[a-z0-9-]{6,60}$/i.test(path) && path !== TEAM_LOGIN_ROUTE ? path : TEAM_LOGIN_ROUTE;
}
