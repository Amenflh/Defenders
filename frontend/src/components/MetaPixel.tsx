"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { loadMetaPixel, trackMeta } from "@/lib/meta-pixel";

/**
 * Pixel Meta (publicités Facebook / Instagram), chargé seulement si un identifiant est saisi dans
 * l'admin (Paramètres › Meta & publicités). Une « PageView » par page visitée, navigation interne comprise.
 */
export function MetaPixel({ id }: { id: string }) {
  const pathname = usePathname();
  useEffect(() => {
    loadMetaPixel(id);
    trackMeta("PageView");
  }, [id, pathname]);
  return null;
}
