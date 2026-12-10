/**
 * Droits qu'un administrateur peut donner à un membre de l'équipe (rôle « staff »).
 * L'administrateur (rôle « admin ») a tous les droits, et lui seul gère les comptes de l'équipe.
 * Même liste côté site : frontend/src/lib/permissions.ts.
 */
export const PERMISSIONS = [
  "statistiques",
  "messages",
  "appels",
  "demandes",
  "devis",
  "paiements",
  "parrainage",
  "ressources",
  "contenu",
  "parametres",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const isPermission = (value: string): value is Permission => (PERMISSIONS as readonly string[]).includes(value);
