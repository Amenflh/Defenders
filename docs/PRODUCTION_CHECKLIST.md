# Checklist Go / No-Go production — Vercel + Neon

Hébergement retenu : deux projets Vercel (`defenders-web` = `frontend/`, `defenders-api` = `backend/`, région `fra1`),
base PostgreSQL Neon `defenders-db` (Francfort), fichiers sur Vercel Blob `defenders-media`.
Détails : section « Déploiement Vercel + Neon » du [README](../README.md).

## A. P0 - Bloquant

### Secrets et variables
- [ ] Aucun secret dans Git (`.env` ignorés, rien dans l'historique)
- [ ] Révoquer tout App Password SMTP déjà exposé, en générer un nouveau dédié au site
- [ ] `defenders-api` : `JWT_SECRET`, `INTERNAL_API_SECRET`, `SITE_URL`, `CORS_ORIGINS`, `ADMIN_*`, `SMTP_*`,
      `CONTACT_TO`, `SECURITY_CONTACT_TO`, `DB_POOL_MAX=3` définis dans Vercel (Production)
- [ ] `defenders-web` : `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_API_SECRET` (même valeur que l'API),
      `BLOB_READ_WRITE_TOKEN`, `NEXT_PUBLIC_BLOB_UPLOADS=true`, `COOKIE_SECURE=true`
- [ ] Intégrations Neon et Blob reliées aux deux projets (`DATABASE_URL`, `BLOB_READ_WRITE_TOKEN` injectés)
- [ ] Mot de passe admin initial changé après la première connexion

### Domaine
- [ ] Domaine de production ajouté au projet `defenders-web` (et sous-domaine API si utilisé), DNS vérifiés
- [ ] HTTPS actif (certificat Vercel), ancien domaine `*.vercel.app` redirigé vers le domaine principal
- [ ] `SITE_URL`, `NEXT_PUBLIC_SITE_URL` et `CORS_ORIGINS` mis à jour avec le domaine final

### Base Neon
- [ ] Toutes les migrations Prisma appliquées avec l'URL directe Neon (`npm run db:migrate`, puis `db:seed:app`)
      — l'API ne migre pas au démarrage
- [ ] Branche Neon de sauvegarde créée avant chaque migration

### Parcours à tester en production
- [ ] Inscription réelle avec e-mail : notification administrateur + confirmation visiteur reçues
- [ ] Pièce jointe PDF/JPG/PNG envoyée et ouverte depuis l'admin
- [ ] Envoi d'une image et d'une vidéo dans l'admin (Blob), visibles sur le site
- [ ] Droits : visiteur, client, membre de l'équipe et admin ne voient que ce qui leur revient
- [ ] Site en FR / AR / EN, ordinateur et téléphone

## B. P1 - Critique

- [ ] Restauration Neon testée (point dans le temps ou branche) sur une branche de test
- [ ] Export `pg_dump` régulier gardé hors Neon
- [ ] Copie des fichiers Blob importants hors Vercel
- [ ] Surveillance de `https://defenders-api.vercel.app/api/health` (UptimeRobot ou équivalent) avec alerte e-mail
- [ ] Alerte en cas d'échec d'envoi SMTP (logs Vercel)
- [ ] Quotas surveillés : Vercel (fonctions, bande passante), Neon (stockage, heures de calcul), Blob (stockage)
- [ ] Logs Vercel consultés après chaque déploiement
- [ ] Déploiements « Preview » Vercel utilisés comme recette, base Neon de branche séparée
- [ ] Scans de dépendances (`npm audit`, Dependabot)
- [ ] Tests API et E2E principaux verts dans la CI avant fusion

## C. P2 - Important

- [ ] Lighthouse / PageSpeed mobile et ordinateur
- [ ] Google Search Console : site vérifié, sitemap envoyé
- [ ] Contrôle SEO robots / sitemap / canonical / données structurées
- [ ] Mentions légales et politique de confidentialité vérifiées
- [ ] Cookies et traceurs tiers (Pixel Meta, TikTok, YouTube) documentés
- [ ] Runbook incidents (que faire si l'API, Neon ou Blob tombe)
- [ ] Guide de mise à jour (migration Neon puis `vercel deploy --prod`)
- [ ] Guide de sauvegarde / restauration Neon
- [ ] Guide utilisateur administrateur et client

## Décision

| Résultat | Décision |
|---|---|
| Tous les P0 validés | Autoriser le déploiement production |
| Un P0 échoué | Interdire le déploiement |
| Aucun P0 échoué mais P1 critique échoué | Déploiement différé ou validation explicite par la direction |
