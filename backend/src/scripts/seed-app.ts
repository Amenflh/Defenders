/**
 * Données initiales de l'application (premier admin, contenus par défaut…) sur la base de DATABASE_URL.
 * Sur Vercel, l'API ne les crée pas au démarrage : lancer ce script après `npm run db:migrate`.
 */
import { ensureSeedData } from "../db/seed.js";
import { prisma } from "../lib/prisma.js";

try {
  await ensureSeedData();
  console.info("[seed] données initiales à jour");
} finally {
  await prisma.$disconnect();
}
