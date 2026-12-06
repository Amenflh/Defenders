"use client";

import { useEffect, useState } from "react";
import { getAdsInsightsAction, getMetaStatusAction, type AdsInsights, type MetaStatus } from "./meta-actions";

const ROWS: { key: keyof Omit<MetaStatus, "capiTestMode">; label: string; hint: string }[] = [
  { key: "messenger", label: "Messenger, Instagram & formulaires de pubs", hint: "MESSENGER_PAGE_ACCESS_TOKEN, MESSENGER_APP_SECRET, MESSENGER_VERIFY_TOKEN" },
  { key: "whatsapp", label: "WhatsApp", hint: "WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID" },
  { key: "conversionsApi", label: "Conversions API (Lead envoyé par le serveur)", hint: "META_CAPI_TOKEN + identifiant du Pixel ci-dessus" },
  { key: "adsInsights", label: "Statistiques des campagnes", hint: "META_AD_ACCOUNT_ID (+ META_ADS_TOKEN)" },
];

/** État des liaisons avec Meta : ce qui est relié, et quelle variable manque sinon (projet Vercel de l'API). */
export function MetaConnections() {
  const [status, setStatus] = useState<MetaStatus | "forbidden" | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getMetaStatusAction().then((r) => alive && setStatus(r)).catch(() => alive && setStatus(null));
    return () => {
      alive = false;
    };
  }, []);
  if (status === "forbidden") return null;
  return (
    <section className="border border-line bg-ink-2 p-4">
      <h3 className="font-display text-lg uppercase text-bone">Liaisons avec Meta</h3>
      {status === undefined && <p className="mt-3 text-sm text-mist">Chargement…</p>}
      {status === null && <p role="alert" className="mt-3 text-sm text-red-300">État indisponible. Réessayez plus tard.</p>}
      {status && (
        <ul className="mt-3 divide-y divide-line/60 text-sm">
          {ROWS.map((row) => (
            <li key={row.key} className="flex flex-wrap items-start justify-between gap-2 py-2">
              <span className="text-bone">
                {row.label}
                {!status[row.key] && <span className="block text-xs text-mist">À configurer : {row.hint}</span>}
              </span>
              <span className={`shrink-0 text-xs font-semibold uppercase tracking-wider ${status[row.key] ? "text-emerald-300" : "text-mist"}`}>{status[row.key] ? "Relié" : "Non relié"}</span>
            </li>
          ))}
        </ul>
      )}
      {status && status.capiTestMode && <p className="mt-2 text-xs text-amber-300">Mode test de la Conversions API actif (META_CAPI_TEST_CODE) : retirez-le une fois les événements vérifiés.</p>}
    </section>
  );
}

const int = new Intl.NumberFormat("fr-FR");

/** Dépenses et résultats des campagnes (Marketing API, lecture seule). */
export function AdsInsightsPanel() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<Awaited<ReturnType<typeof getAdsInsightsAction>> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getAdsInsightsAction(days).then((r) => alive && setData(r)).catch(() => alive && setData({ error: "Statistiques indisponibles. Réessayez plus tard." }));
    return () => {
      alive = false;
    };
  }, [days]);

  if (data === "forbidden") return null;
  const money = (value: number | null, currency: string) =>
    value === null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: currency || "TND", maximumFractionDigits: 2 }).format(value);
  const insights = data && !("error" in data) ? (data as AdsInsights) : null;

  return (
    <section className="border border-line bg-ink-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-lg uppercase text-bone">Campagnes publicitaires</h3>
        <div role="group" aria-label="Période" className="flex border border-line text-xs">
          {([7, 30, 90] as const).map((d) => (
            <button key={d} type="button" onClick={() => {
                if (d === days) return;
                setData(undefined);
                setDays(d);
              }} aria-pressed={days === d} className={`px-3 py-1.5 ${days === d ? "bg-gold text-ink" : "text-mist hover:text-bone"}`}>
              {d} j
            </button>
          ))}
        </div>
      </div>
      {data === undefined && <p className="mt-3 text-sm text-mist">Chargement…</p>}
      {data && typeof data === "object" && "error" in data && <p role="alert" className="mt-3 text-sm text-red-300">{data.error}</p>}
      {insights && !insights.configured && (
        <p className="mt-3 text-sm text-mist">Non relié : ajoutez META_AD_ACCOUNT_ID (et un jeton avec le droit ads_read) dans le projet Vercel de l&apos;API pour voir ici les dépenses et le coût par prospect.</p>
      )}
      {insights && insights.configured && (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Dépensé", money(insights.total.spend, insights.currency)],
              ["Prospects", int.format(insights.total.leads)],
              ["Conversations", int.format(insights.total.messages)],
              ["Coût par résultat", money(insights.total.costPerResult, insights.currency)],
            ].map(([label, value]) => (
              <div key={label} className="border border-line p-3">
                <dt className="text-[0.65rem] uppercase tracking-widest text-mist">{label}</dt>
                <dd className="mt-1 font-display text-xl text-bone tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {insights.campaigns.length === 0 ? (
            <p className="mt-3 text-sm text-mist">Aucune campagne active sur cette période.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="text-xs text-mist">
                  <tr className="border-b border-line">
                    <th className="py-2 pe-3 font-medium">Campagne</th>
                    <th className="py-2 pe-3 text-end font-medium">Dépensé</th>
                    <th className="py-2 pe-3 text-end font-medium">Clics</th>
                    <th className="py-2 pe-3 text-end font-medium">Prospects</th>
                    <th className="py-2 pe-3 text-end font-medium">Conversations</th>
                    <th className="py-2 text-end font-medium">Coût / résultat</th>
                  </tr>
                </thead>
                <tbody>
                  {insights.campaigns.map((c) => (
                    <tr key={c.id || c.name} className="border-b border-line/60 text-bone last:border-0">
                      <td className="py-2 pe-3">{c.name}</td>
                      <td className="py-2 pe-3 text-end tabular-nums">{money(c.spend, insights.currency)}</td>
                      <td className="py-2 pe-3 text-end tabular-nums">{int.format(c.clicks)}</td>
                      <td className="py-2 pe-3 text-end tabular-nums">{int.format(c.leads)}</td>
                      <td className="py-2 pe-3 text-end tabular-nums">{int.format(c.messages)}</td>
                      <td className="py-2 text-end tabular-nums">{money(c.costPerResult, insights.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-mist">Compte {insights.account} · chiffres de Meta (peuvent changer pendant 48 h).</p>
        </>
      )}
    </section>
  );
}
