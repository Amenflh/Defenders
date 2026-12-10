import { existsSync } from "node:fs";
import { resolve } from "node:path";

// En local, charge backend/.env (Node ≥ 20.12). Dans Docker, les variables viennent de docker-compose.
if (existsSync(".env")) process.loadEnvFile(".env");

function toInt(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variable d'environnement manquante : ${name} (voir backend/.env.example)`);
  }
  return value;
}

function jwtSecret(): string {
  const secret = required("JWT_SECRET");
  if (secret.length < 32) throw new Error("JWT_SECRET doit contenir au moins 32 caractères (voir backend/.env.example)");
  return secret;
}

/** Exécution sur Vercel (fonction serverless) : disque en lecture seule hors de /tmp. */
const onVercel = Boolean(process.env.VERCEL);

export const config = {
  port: toInt(process.env.PORT, 4000),
  host: process.env.HOST ?? "0.0.0.0",
  /** Origines autorisées à appeler l'API depuis un navigateur (séparées par des virgules). */
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3001,http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  /** Chaîne de connexion PostgreSQL : postgres://utilisateur:motdepasse@hôte:5432/base */
  databaseUrl: required("DATABASE_URL"),
  /**
   * Connexions PostgreSQL ouvertes par instance de l'API (10 par défaut). Avec plusieurs instances,
   * garder (instances × DB_POOL_MAX) sous la limite max_connections de PostgreSQL.
   */
  dbPoolMax: Math.min(100, Math.max(2, toInt(process.env.DB_POOL_MAX, 10))),
  /** Adresse publique du site (liens dans les e-mails). */
  siteUrl: (process.env.SITE_URL ?? "http://localhost:3001").replace(/\/+$/, ""),
  /** Clé des tâches planifiées (Vercel Cron l'envoie en « Authorization: Bearer … ») ; vide = tâches désactivées. */
  cronSecret: process.env.CRON_SECRET ?? "",
  /** Signature des jetons JWT (HS256) : au moins 32 caractères aléatoires. */
  jwt: {
    secret: jwtSecret(),
    issuer: "defenders-api",
    audience: "defenders-web",
  },
  /** Documentation Swagger sur /api/docs : toujours en développement, en production si API_DOCS=true. */
  apiDocs: process.env.NODE_ENV !== "production" || process.env.API_DOCS === "true",
  /**
   * Fichiers téléversés (images et vidéos), servis sous /uploads.
   * Sur Vercel, seul /tmp est inscriptible : les fichiers y vont sur Vercel Blob (voir lib/blob.ts),
   * ces dossiers ne servent plus qu'aux fichiers temporaires.
   */
  uploads: {
    dir: resolve(process.env.UPLOAD_DIR ?? (onVercel ? "/tmp/uploads" : "uploads")),
    /** Fichiers du tableau de bord (CMS), servis sous /uploads. */
    cmsDir: resolve(process.env.CMS_UPLOAD_DIR ?? (onVercel ? "/tmp/cms-uploads" : "src/assets/uploads")),
    maxImageMb: toInt(process.env.MAX_IMAGE_MB, 5),
    maxVideoMb: toInt(process.env.MAX_VIDEO_MB, 100),
    /** Ressources réservées aux inscrits : HORS du dossier public, servies seulement après contrôle d'accès. */
    privateDir: resolve(process.env.PRIVATE_UPLOAD_DIR ?? (onVercel ? "/tmp/private-uploads" : "private-uploads")),
  },
  /** Durée de validité d'une session (et du JWT correspondant). */
  sessionTtlHours: toInt(process.env.SESSION_TTL_HOURS, 12),
  /** Compte admin créé au démarrage s'il n'existe encore aucun admin. */
  adminSeed: {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    name: process.env.ADMIN_NAME ?? "Administrateur",
  },
  /**
   * Paiement en ligne de l'acompte (Konnect, passerelle tunisienne : carte, wallet, e-DINAR).
   * Sans clé : mode « simulation » en développement, paiement désactivé en production.
   */
  konnect: {
    apiKey: process.env.KONNECT_API_KEY ?? "",
    walletId: process.env.KONNECT_WALLET_ID ?? "",
    /** Bac à sable par défaut ; production : https://api.konnect.network/api/v2 */
    apiUrl: (process.env.KONNECT_API_URL ?? "https://api.sandbox.konnect.network/api/v2").replace(/\/+$/, ""),
  },
  /**
   * Page Facebook reliée à la messagerie (Messenger Platform).
   * Sans jeton de page : les conversations Messenger sont désactivées (le webhook répond 404).
   */
  messenger: {
    /** Jeton d'accès de la page (Meta for Developers → Messenger → paramètres de l'API). */
    pageAccessToken: process.env.MESSENGER_PAGE_ACCESS_TOKEN ?? "",
    /** Clé secrète de l'application : vérifie la signature X-Hub-Signature-256 de chaque webhook. */
    appSecret: process.env.MESSENGER_APP_SECRET ?? "",
    /** Jeton choisi librement, recopié dans la configuration du webhook chez Meta. */
    verifyToken: process.env.MESSENGER_VERIFY_TOKEN ?? "",
    /** Page à utiliser quand le jeton est celui d'un utilisateur système relié à plusieurs pages (facultatif). */
    pageId: process.env.MESSENGER_PAGE_ID ?? "",
    graphUrl: `https://graph.facebook.com/${process.env.MESSENGER_GRAPH_VERSION ?? "v24.0"}`,
  },
  /**
   * WhatsApp Business (Cloud API) : messages WhatsApp dans la même boîte que Messenger.
   * Sans jeton ni numéro : désactivé (le webhook /api/webhooks/whatsapp répond 404).
   */
  whatsapp: {
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? "",
    /** « Phone number ID » (WhatsApp → API Setup), pas le numéro lui-même. */
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
    /** Application Meta de WhatsApp ; par défaut la même que Messenger. */
    appSecret: process.env.WHATSAPP_APP_SECRET || process.env.MESSENGER_APP_SECRET || "",
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || process.env.MESSENGER_VERIFY_TOKEN || "",
  },
  /** Publicités Meta : Conversions API (événements envoyés par le serveur) et statistiques des campagnes. */
  meta: {
    /** Identifiant de l'application Meta (bouton « Connecter avec Facebook » de l'admin › Pages Facebook & Instagram). */
    appId: process.env.META_APP_ID ?? "",
    /** Jeton de la Conversions API (Events Manager → Pixel → Paramètres → Générer un jeton d'accès). */
    capiToken: process.env.META_CAPI_TOKEN ?? "",
    /** Code « Test events » d'Events Manager, pour vérifier les envois (à retirer ensuite). */
    capiTestCode: process.env.META_CAPI_TEST_CODE ?? "",
    /** Compte publicitaire (« act_123… » ou les chiffres seuls). */
    adAccountId: (process.env.META_AD_ACCOUNT_ID ?? "").replace(/^act_/, ""),
    /** Jeton avec le droit ads_read (utilisateur système) ; par défaut celui de la page. */
    adsToken: process.env.META_ADS_TOKEN || process.env.MESSENGER_PAGE_ACCESS_TOKEN || "",
  },
  /**
   * Secret partagé avec le frontend : authentifie l'en-tête X-Client-IP (IP du visiteur).
   * Indispensable sur Vercel, qui réécrit X-Forwarded-For entre le frontend et l'API.
   */
  internalApiSecret: process.env.INTERNAL_API_SECRET ?? "",
  isProduction: process.env.NODE_ENV === "production",
  smtp: {
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: toInt(process.env.SMTP_PORT, 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    contactTo: process.env.CONTACT_TO ?? "",
    securityContactTo: process.env.SECURITY_CONTACT_TO ?? process.env.CONTACT_TO ?? "",
  },
} as const;
