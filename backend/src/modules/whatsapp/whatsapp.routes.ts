import express, { Router, type RequestHandler } from "express";
import { config } from "../../config.js";
import { isValidSignature } from "../messenger/messenger.service.js";
import { whatsappEnabled } from "./whatsapp.graph.js";
import { handleWhatsappWebhook, type WhatsappPayload } from "./whatsapp.service.js";

/**
 * /api/webhooks/whatsapp — adresse appelée par Meta (via le relais du frontend /webhooks/whatsapp).
 * GET : vérification lors de l'abonnement ; POST : messages reçus, signés avec la clé de l'application.
 */
export const whatsappWebhookRoutes = Router();

const verify: RequestHandler = (req, res) => {
  const { "hub.mode": mode, "hub.verify_token": token, "hub.challenge": challenge } = req.query;
  if (whatsappEnabled() && config.whatsapp.verifyToken && mode === "subscribe" && token === config.whatsapp.verifyToken && typeof challenge === "string") {
    res.type("text/plain").send(challenge);
    return;
  }
  res.sendStatus(403);
};

const receive: RequestHandler = async (req, res) => {
  if (!whatsappEnabled() || !config.whatsapp.appSecret) {
    res.sendStatus(404);
    return;
  }
  const raw = req.body;
  if (!Buffer.isBuffer(raw) || !isValidSignature(raw, req.get("x-hub-signature-256"), config.whatsapp.appSecret)) {
    res.sendStatus(401);
    return;
  }
  let payload: WhatsappPayload;
  try {
    payload = JSON.parse(raw.toString("utf8")) as WhatsappPayload;
  } catch {
    res.sendStatus(400);
    return;
  }
  // Une erreur (base indisponible…) renvoie 500 : Meta renverra l'événement, les doublons sont ignorés.
  await handleWhatsappWebhook(payload);
  res.sendStatus(200);
};

whatsappWebhookRoutes.get("/", verify);
whatsappWebhookRoutes.post("/", express.raw({ type: "*/*", limit: "1mb" }), receive);
