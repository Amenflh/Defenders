/**
 * Droits d'un membre de l'équipe (rôle « staff »), même liste que backend/src/lib/permissions.ts.
 * L'administrateur a tous les droits et gère seul les comptes de l'équipe.
 */
export const PERMISSIONS = {
  statistiques: { label: "Aperçu et statistiques", hint: "Tableau de bord, chiffres et évolution." },
  messages: { label: "Messages", hint: "Lire et répondre aux clients (site et Messenger), statistiques des publicités." },
  appels: { label: "Centre d'appel", hint: "Numéros laissés dans les messages et inscriptions : appeler, noter, programmer un rappel, réponse automatique." },
  demandes: { label: "Demandes et inscriptions", hint: "Voir les demandes d'information et d'inscription, changer leur statut (contacté, inscrit…)." },
  devis: { label: "Devis sécurité", hint: "Demandes de devis de la Security Academy." },
  paiements: { label: "Paiements", hint: "Acomptes reçus et réglage du montant." },
  parrainage: { label: "Parrainage", hint: "Parrains, filleuls et récompenses." },
  ressources: { label: "Ressources des clients", hint: "Supports de cours privés envoyés aux inscrits." },
  contenu: { label: "Contenu du site", hint: "Éditeur visuel, formations, historique, formateurs, médias, FAQ, partenaires, textes." },
  parametres: { label: "Paramètres", hint: "Coordonnées, identité, pages légales, Meta & publicités." },
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

/** Rôles prêts à l'emploi : l'administrateur peut ensuite cocher ou décocher chaque droit. */
export const ROLE_PRESETS: { label: string; permissions: Permission[] }[] = [
  { label: "Chargé(e) clientèle", permissions: ["messages", "appels", "demandes", "devis"] },
  { label: "Commercial(e)", permissions: ["appels", "demandes", "devis", "paiements", "parrainage", "statistiques"] },
  { label: "Comptable", permissions: ["paiements", "parrainage", "statistiques"] },
  { label: "Pédagogie", permissions: ["ressources", "demandes"] },
  { label: "Éditeur de contenu", permissions: ["contenu"] },
  { label: "Marketing", permissions: ["statistiques", "messages", "contenu", "parametres"] },
];

type TeamUser = { role: string; permissions?: string[] };

/** Administrateur ou membre de l'équipe. */
export const isTeam = (user: TeamUser | null | undefined | "unavailable"): boolean =>
  !!user && user !== "unavailable" && (user.role === "admin" || user.role === "staff");

/** L'utilisateur a-t-il ce droit ? (toujours vrai pour l'administrateur) */
export const can = (user: TeamUser | null | undefined | "unavailable", permission: Permission): boolean =>
  !!user && user !== "unavailable" && (user.role === "admin" || (user.role === "staff" && !!user.permissions?.includes(permission)));
