import express, { Router, type RequestHandler } from "express";
import { config } from "../../config.js";
import { handleWebhook, isValidSignature, type WebhookPayload } from "./messenger.service.js";

/**
 * /api/webhooks/messenger — adresse appelée par Meta (via le relais du frontend /webhooks/messenger).
 * GET : vérification lors de l'abonnement ; POST : événements de la page, signés avec la clé de l'application.
 */
export const messengerWebhookRoutes = Router();

const verify: RequestHandler = (req, res) => {
  const { "hub.mode": mode, "hub.verify_token": token, "hub.challenge": challenge } = req.query;
  // Pas besoin d'une page reliée : Meta vérifie l'adresse avant qu'on relie les pages dans l'admin.
  if (config.messenger.appSecret && config.messenger.verifyToken && mode === "subscribe" && token === config.messenger.verifyToken && typeof challenge === "string") {
    res.type("text/plain").send(challenge);
    return;
  }
  res.sendStatus(403);
};

const receive: RequestHandler = async (req, res) => {
  if (!config.messenger.appSecret) {
    res.sendStatus(404);
    return;
  }
  const raw = req.body;
  if (!Buffer.isBuffer(raw) || !isValidSignature(raw, req.get("x-hub-signature-256"))) {
    res.sendStatus(401);
    return;
  }
  let payload: WebhookPayload;
  try {
    payload = JSON.parse(raw.toString("utf8")) as WebhookPayload;
  } catch {
    res.sendStatus(400);
    return;
  }
  // Une erreur (base indisponible…) renvoie 500 : Facebook renverra l'événement, les doublons sont ignorés.
  await handleWebhook(payload);
  res.sendStatus(200);
};

messengerWebhookRoutes.get("/", verify);
// Corps brut : la signature porte sur les octets exacts envoyés par Facebook.
messengerWebhookRoutes.post("/", express.raw({ type: "*/*", limit: "1mb" }), receive);
