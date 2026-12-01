import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { RequestHandler } from "express";
import { config } from "../config.js";

function sameSecret(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * IP du visiteur transmise par le frontend (X-Client-IP), acceptée seulement avec le secret partagé.
 * Sur Vercel, X-Forwarded-For est réécrit par la plateforme et ne contiendrait que l'IP du frontend :
 * sans cela, tous les visiteurs partageraient les mêmes limites (rate limit).
 */
export const clientIpFromFrontend: RequestHandler = (req, _res, next) => {
  const secret = req.get("x-internal-secret");
  const ip = req.get("x-client-ip")?.trim();
  if (config.internalApiSecret && secret && ip && isIP(ip) && sameSecret(secret, config.internalApiSecret)) {
    Object.defineProperty(req, "ip", { value: ip, configurable: true, enumerable: true });
  }
  next();
};
