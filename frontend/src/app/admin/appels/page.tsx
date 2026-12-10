import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { accountLabel, type MetaAccount } from "@/lib/chat";
import { apiFetch } from "@/lib/session";
import { AddLeadForm, AutoReplySettings, LeadRow } from "./CallCenter";
import { STATUS, STATUS_KEYS, type AdStatRow, type CallCenterSettings, type LeadList } from "./types";

export const metadata: Metadata = { title: "Centre d'appel · Espace admin" };

type Search = { vue?: string; statut?: string; source?: string; compte?: string; q?: string; page?: string; limit?: string };
const VIEWS = [
  ["aujourdhui", "À traiter aujourd'hui"],
  ["nouveaux", "Jamais appelés"],
  ["moi", "Mes contacts"],
  ["tous", "Tous"],
] as const;
const LIMITS = [10, 25, 50, 100];

async function load<T>(path: string): Promise<T | "forbidden" | null> {
  const res = await apiFetch(path).catch(() => null);
  if (res?.status === 401) redirect("/login?next=/admin/appels");
  if (res?.status === 403) return "forbidden";
  return res?.ok ? ((await res.json()) as T) : null;
}

export default async function CallCenterPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const vue = VIEWS.some(([key]) => key === params.vue) ? params.vue! : "aujourdhui";
  const limit = LIMITS.includes(Number(params.limit)) ? Number(params.limit) : 25;
  const page = Math.max(1, Number(params.page) || 1);
  const query = new URLSearchParams({ vue, limit: String(limit), page: String(page) });
  if (params.statut && params.statut in STATUS) query.set("status", params.statut);
  if (params.source) query.set("source", params.source);
  if (params.q) query.set("q", params.q);
  // Page Facebook d'origine : filtre la liste et les résultats par publicité.
  if (params.compte) query.set("compte", params.compte);
  const statsQuery = params.compte ? `?${new URLSearchParams({ compte: params.compte })}` : "";

  const [list, settings, stats, accountsData] = await Promise.all([
    load<LeadList>(`/api/admin/appels?${query}`),
    load<{ settings: CallCenterSettings }>("/api/admin/appels/settings"),
    load<{ rows: AdStatRow[]; sources: Record<string, string> }>(`/api/admin/appels/stats${statsQuery}`),
    load<{ pages: MetaAccount[] }>("/api/admin/meta/pages/accounts"),
  ]);
  const accounts = accountsData && accountsData !== "forbidden" ? accountsData.pages : [];

  /** Lien qui garde les filtres en cours et change ceux donnés. */
  const href = (changes: Partial<Search>) => {
    const next = { vue, statut: params.statut, source: params.source, compte: params.compte, q: params.q, limit: String(limit), page: "1", ...changes };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    if (qs.get("page") === "1") qs.delete("page");
    if (qs.get("limit") === "25") qs.delete("limit");
    if (qs.get("vue") === "aujourdhui") qs.delete("vue");
    return `/admin/appels${qs.size ? `?${qs}` : ""}`;
  };
  const exportHref = `/admin/appels/export?${query}`;

  if (list === "forbidden") {
    return <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">Votre compte n&apos;a pas accès au centre d&apos;appel. Demandez le droit « Centre d&apos;appel » à l&apos;administrateur.</p>;
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow text-gold">Suivi</p>
          <h1 className="mt-2 font-display text-2xl uppercase text-bone">Centre d&apos;appel</h1>
          <p className="mt-2 max-w-2xl text-sm text-mist">
            Les numéros laissés dans Messenger, Instagram et WhatsApp, les inscriptions du site et les formulaires des publicités arrivent ici tout seuls.
            Appelez, notez le résultat, programmez un rappel.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={exportHref} className="flex min-h-11 items-center border border-line px-4 text-xs uppercase tracking-[0.12em] text-mist hover:text-bone">Exporter (Excel)</a>
          <AddLeadForm />
        </div>
      </div>

      {list === null ? (
        <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">Impossible de charger le centre d&apos;appel : l&apos;API ne répond pas.</p>
      ) : (
        <>
          {/* Chiffres */}
          <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="À traiter aujourd'hui" value={list.due} tone="text-gold" href={href({ vue: "aujourdhui", statut: undefined })} />
            <Stat label="Rappels en retard" value={list.overdue} tone={list.overdue ? "text-red-300" : "text-bone"} href={href({ vue: "aujourdhui", statut: "rappeler" })} />
            <Stat label="Intéressés" value={list.counts.interesse} tone="text-violet-300" href={href({ vue: "tous", statut: "interesse" })} />
            <Stat label="Inscrits" value={list.counts.inscrit} tone="text-emerald-400" href={href({ vue: "tous", statut: "inscrit" })} />
          </div>

          {/* Vues */}
          <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Vue">
            {VIEWS.map(([key, label]) => (
              <Link key={key} href={href({ vue: key, statut: undefined })} role="tab" aria-selected={vue === key && !params.statut}
                className={`flex min-h-10 items-center border px-3 text-xs uppercase tracking-wider ${vue === key && !params.statut ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>
                {label}
              </Link>
            ))}
          </div>

          {/* Filtres */}
          <form action="/admin/appels" className="mb-5 flex flex-wrap items-center gap-2">
            <input type="hidden" name="vue" value={vue} />
            <input name="q" defaultValue={params.q} placeholder="Nom, numéro, formation, note…" aria-label="Rechercher"
              className="min-h-11 w-full min-w-0 border border-line bg-ink px-3 text-sm text-bone placeholder:text-mist/60 focus:border-gold focus:outline-none sm:w-auto sm:max-w-xs sm:flex-1" />
            <select name="statut" defaultValue={params.statut ?? ""} aria-label="Statut" className="min-h-11 border border-line bg-ink px-3 text-sm text-bone">
              <option value="">Tous les statuts</option>
              {STATUS_KEYS.map((s) => <option key={s} value={s}>{STATUS[s].label} ({list.counts[s]})</option>)}
            </select>
            <select name="source" defaultValue={params.source ?? ""} aria-label="Origine" className="min-h-11 border border-line bg-ink px-3 text-sm text-bone">
              <option value="">Toutes les origines</option>
              {Object.entries(list.sources).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            {accounts.length > 1 && (
              <select name="compte" defaultValue={params.compte ?? ""} aria-label="Page" className="min-h-11 border border-line bg-ink px-3 text-sm text-bone">
                <option value="">Toutes les pages</option>
                {accounts.map((a) => <option key={a.pageId} value={a.pageId}>{a.name}</option>)}
              </select>
            )}
            <button type="submit" className="min-h-11 bg-gold px-4 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-bone">Filtrer</button>
            {(params.q || params.statut || params.source || params.compte) && <Link href={href({ q: undefined, statut: undefined, source: undefined, compte: undefined })} className="text-xs text-mist underline">Effacer</Link>}
          </form>

          {list.leads.length === 0 ? (
            <div className="border border-dashed border-line p-10 text-center">
              <p className="text-bone">{vue === "aujourdhui" ? "Rien à traiter aujourd'hui. Bravo !" : "Aucun contact ici."}</p>
              <p className="mt-2 text-sm text-mist">Dès qu&apos;un client écrit son numéro sur Facebook, Instagram ou WhatsApp, ou s&apos;inscrit sur le site, il apparaît ici.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {list.leads.map((lead) => <LeadRow key={`${lead.id}-${lead.status}-${lead.attempts}-${lead.callbackAt}`} lead={lead} team={list.team} sources={list.sources}
                page={accounts.length ? accountLabel(accounts, lead.conversation?.metaAccountId ?? lead.registration?.sourcePageId) : null} />)}
            </ul>
          )}

          {/* Pagination */}
          <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-mist">
            <span>{list.total} contact{list.total > 1 ? "s" : ""}</span>
            <div className="flex flex-wrap items-center gap-1">
              {Array.from({ length: list.pages }, (_, i) => i + 1)
                .filter((n) => n === 1 || n === list.pages || Math.abs(n - page) <= 2)
                .map((n, i, all) => (
                  <span key={n} className="flex items-center gap-1">
                    {i > 0 && n - all[i - 1] > 1 && <span aria-hidden>…</span>}
                    <Link href={href({ page: String(n) })} aria-current={n === page ? "page" : undefined}
                      className={`grid min-h-10 min-w-10 place-items-center border ${n === page ? "border-gold bg-gold text-ink" : "border-line hover:text-bone"}`}>{n}</Link>
                  </span>
                ))}
            </div>
            <span className="flex items-center gap-1">
              Par page
              {LIMITS.map((n) => (
                <Link key={n} href={href({ limit: String(n) })} aria-current={n === limit ? "true" : undefined}
                  className={`grid min-h-10 min-w-10 place-items-center border ${n === limit ? "border-gold text-gold" : "border-line hover:text-bone"}`}>{n}</Link>
              ))}
            </span>
          </nav>
        </>
      )}

      {stats && stats !== "forbidden" && stats.rows.length > 0 && <AdResults rows={stats.rows} sources={stats.sources} page={params.compte ? accounts.find((a) => a.pageId === params.compte)?.name : undefined} />}

      {settings && settings !== "forbidden" && <AutoReplySettings initial={settings.settings} />}
    </section>
  );
}

function Stat({ label, value, tone, href }: { label: string; value: number; tone: string; href: string }) {
  return (
    <Link href={href} className="border border-line bg-ink-2/40 p-4 transition-colors hover:border-gold/60">
      <p className="text-xs uppercase tracking-wider text-mist">{label}</p>
      <p className={`mt-2 font-display text-3xl ${tone}`}>{value}</p>
    </Link>
  );
}

/** Ce que rapporte chaque publicité : numéros reçus, intéressés, inscrits. */
function AdResults({ rows, sources, page }: { rows: AdStatRow[]; sources: Record<string, string>; page?: string }) {
  const rate = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)} %` : "—");
  return (
    <section className="mt-10 border border-line bg-ink-2/40 p-5 sm:p-6">
      <h2 className="font-display text-xl uppercase text-bone">Résultats par publicité{page ? ` · ${page}` : ""}</h2>
      <p className="mt-1 mb-5 max-w-3xl text-sm text-mist">
        Combien de numéros chaque publicité a apportés, et combien sont devenus inscrits. Une publicité qui donne beaucoup de numéros mais peu d&apos;inscrits attire les mauvaises personnes.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-start text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wider text-mist">
              <th scope="col" className="py-2 pe-4 text-start font-normal">Publicité / origine</th>
              <th scope="col" className="py-2 pe-4 text-end font-normal">Numéros</th>
              <th scope="col" className="py-2 pe-4 text-end font-normal">Intéressés</th>
              <th scope="col" className="py-2 pe-4 text-end font-normal">Inscrits</th>
              <th scope="col" className="py-2 text-end font-normal">Taux d&apos;inscription</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.ad}-${row.source}`} className="border-b border-line/60">
                <td className="py-2.5 pe-4 text-bone">{row.ad ? row.ad : <span className="text-mist">Sans publicité · {sources[row.source] ?? row.source}</span>}</td>
                <td className="py-2.5 pe-4 text-end text-bone">{row.total}</td>
                <td className="py-2.5 pe-4 text-end text-violet-300">{row.interested}</td>
                <td className="py-2.5 pe-4 text-end text-emerald-400">{row.registered}</td>
                <td className="py-2.5 text-end text-bone">{rate(row.registered, row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
