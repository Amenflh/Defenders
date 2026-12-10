-- Centre d'appel : contacts à appeler (numéros laissés dans les messages, inscriptions, Lead Ads) et leur historique.
-- Messagerie : réponse automatique (une fois par conversation) et drapeau « admin doit répondre ».

-- CreateEnum
CREATE TYPE "CallStatus" AS ENUM ('a_appeler', 'pas_de_reponse', 'rappeler', 'interesse', 'inscrit', 'pas_interesse');

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN "needs_reply" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "auto_reply_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN "automatic" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "call_leads" (
    "id" SERIAL NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'a_appeler',
    "callback_at" TIMESTAMPTZ(6),
    "note" TEXT NOT NULL DEFAULT '',
    "interest" TEXT NOT NULL DEFAULT '',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_call_at" TIMESTAMPTZ(6),
    "assignee_id" INTEGER,
    "conversation_id" INTEGER,
    "registration_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "call_leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "call_events" (
    "id" SERIAL NOT NULL,
    "lead_id" INTEGER NOT NULL,
    "author_id" INTEGER,
    "status" "CallStatus",
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "call_leads_phone_key" ON "call_leads"("phone");
CREATE INDEX "call_leads_status_callback_at_idx" ON "call_leads"("status", "callback_at");
CREATE INDEX "call_leads_created_at_idx" ON "call_leads"("created_at" DESC);
CREATE INDEX "call_events_lead_id_id_idx" ON "call_events"("lead_id", "id");

-- AddForeignKey
ALTER TABLE "call_leads" ADD CONSTRAINT "call_leads_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "call_leads" ADD CONSTRAINT "call_leads_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "call_leads" ADD CONSTRAINT "call_leads_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "call_leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
