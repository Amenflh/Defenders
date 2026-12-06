-- Membres de l'équipe avec des droits choisis par l'administrateur.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'staff';
ALTER TABLE "users" ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
