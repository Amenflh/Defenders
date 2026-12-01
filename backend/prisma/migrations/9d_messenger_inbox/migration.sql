-- Messagerie : les conversations de la page Facebook (Messenger) arrivent dans la même boîte que celles du site.

-- CreateEnum
CREATE TYPE "ChatChannel" AS ENUM ('site', 'messenger');

-- AlterTable
ALTER TABLE "conversations"
    ADD COLUMN "channel" "ChatChannel" NOT NULL DEFAULT 'site',
    ALTER COLUMN "user_id" DROP NOT NULL,
    ADD COLUMN "messenger_psid" TEXT,
    ADD COLUMN "contact_name" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "source_ad_id" TEXT,
    ADD COLUMN "source_ad_title" TEXT,
    ADD COLUMN "last_inbound_at" TIMESTAMPTZ(6);

-- Une conversation « site » appartient à un compte ; une conversation « messenger » à un contact de la page.
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_channel_owner_check" CHECK (
    ("channel" = 'site' AND "user_id" IS NOT NULL AND "messenger_psid" IS NULL)
    OR ("channel" = 'messenger' AND "messenger_psid" IS NOT NULL AND "user_id" IS NULL)
);

-- CreateIndex
CREATE UNIQUE INDEX "conversations_messenger_psid_key" ON "conversations"("messenger_psid");

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN "external_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_external_id_key" ON "chat_messages"("external_id");
