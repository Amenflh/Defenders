-- Plusieurs pages Facebook et comptes Instagram : pages reliées (jetons), page de chaque conversation et formulaire.

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN "meta_account_id" TEXT;

-- AlterTable
ALTER TABLE "registrations" ADD COLUMN "source_page_id" TEXT;

-- CreateTable
CREATE TABLE "meta_pages" (
    "id" SERIAL NOT NULL,
    "page_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "access_token" TEXT NOT NULL,
    "picture_url" TEXT NOT NULL DEFAULT '',
    "instagram_id" TEXT,
    "instagram_username" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "subscribed" BOOLEAN NOT NULL DEFAULT false,
    "last_error" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "meta_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "meta_pages_page_id_key" ON "meta_pages"("page_id");
CREATE UNIQUE INDEX "meta_pages_instagram_id_key" ON "meta_pages"("instagram_id");
