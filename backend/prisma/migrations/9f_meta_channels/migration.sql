-- Canaux Meta : Instagram Direct et WhatsApp dans la messagerie ; prospects des publicités (Lead Ads) dans les demandes.

-- AlterEnum
ALTER TYPE "ChatChannel" ADD VALUE IF NOT EXISTS 'instagram';
ALTER TYPE "ChatChannel" ADD VALUE IF NOT EXISTS 'whatsapp';

-- Un contact Meta est unique par canal (un numéro WhatsApp et un identifiant Messenger ne se confondent pas).
DROP INDEX IF EXISTS "conversations_messenger_psid_key";
CREATE UNIQUE INDEX "conversations_channel_messenger_psid_key" ON "conversations"("channel", "messenger_psid");

-- Conversation « site » : un compte ; tout autre canal : un contact Meta.
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_channel_owner_check";
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_channel_owner_check" CHECK (
    ("channel" = 'site' AND "user_id" IS NOT NULL AND "messenger_psid" IS NULL)
    OR ("channel" <> 'site' AND "messenger_psid" IS NOT NULL AND "user_id" IS NULL)
);

-- AlterTable
ALTER TABLE "registrations"
    ADD COLUMN "source" TEXT NOT NULL DEFAULT 'site',
    ADD COLUMN "external_id" TEXT,
    ADD COLUMN "source_ad" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "registrations_external_id_key" ON "registrations"("external_id");
