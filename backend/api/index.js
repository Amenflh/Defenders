/**
 * Point d'entrée de l'API sur Vercel (fonction serverless) : l'application Express compilée dans dist/
 * (`npm run build`). Toutes les adresses y sont redirigées (vercel.json). Les migrations et les données
 * initiales se font au déploiement (`npm run db:migrate` puis `npm run db:seed:app`), pas à chaque démarrage.
 * En local et dans Docker, c'est src/server.ts qui démarre l'API.
 */
import { createApp } from "../dist/app.js";

export default createApp();
