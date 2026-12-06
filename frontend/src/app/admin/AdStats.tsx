"use client";

import { useEffect, useState } from "react";
import { getAdStatsAction, type AdStatsData } from "./chat-actions";

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Tunis" });

/** Publicités « Envoyer un message » : combien de conversations chacune a apportées, et combien ont eu une réponse. */
export function AdStats() {
  const [data, setData] = useState<AdStatsData | "forbidden" | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getAdStatsAction().then((result) => alive && setData(result)).catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section className="border border-line bg-ink-2 p-4">
      <h3 className="font-display text-lg uppercase text-bone">Conversations venues des publicités</h3>
      {data === undefined && <p className="mt-3 text-sm text-mist">Chargement…</p>}
      {data === null && <p role="alert" className="mt-3 text-sm text-red-300">Statistiques indisponibles. Réessayez plus tard.</p>}
      {data === "forbidden" && <p className="mt-3 text-sm text-mist">Réservé aux comptes qui ont le droit « Messages ».</p>}
      {data && data !== "forbidden" && (
        <>
          <p className="mt-2 text-sm text-mist">
            {data.fromAds} conversation{data.fromAds === 1 ? "" : "s"} Messenger, Instagram ou WhatsApp sur {data.messengerConversations} viennent d&apos;une publicité.
          </p>
          {data.ads.length === 0 ? (
            <p className="mt-3 text-sm text-mist">Aucune pour l&apos;instant. Elles apparaissent ici dès qu&apos;un client clique sur « Envoyer un message » dans une publicité de la page.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="text-xs text-mist">
                  <tr className="border-b border-line">
                    <th className="py-2 pe-3 font-medium">Publicité</th>
                    <th className="py-2 pe-3 text-end font-medium">Conversations</th>
                    <th className="py-2 pe-3 text-end font-medium">Répondues</th>
                    <th className="py-2 font-medium">Dernière</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ads.map((ad) => (
                    <tr key={ad.adId} className="border-b border-line/60 text-bone last:border-0">
                      <td className="py-2 pe-3">
                        {ad.adTitle || "Sans titre"}
                        <span className="block text-xs text-mist">n° {ad.adId}</span>
                      </td>
                      <td className="py-2 pe-3 text-end tabular-nums">{ad.conversations}</td>
                      <td className="py-2 pe-3 text-end tabular-nums">{ad.replied}</td>
                      <td className="py-2 text-mist">{dateFmt.format(new Date(ad.lastAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
