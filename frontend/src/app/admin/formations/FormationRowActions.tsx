"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteFormation, setFormationStatus } from "./actions";
import { publishFormationOnFacebookAction } from "../meta-actions";

/** Actions rapides d'une ligne : modifier, publier / dépublier, archiver, supprimer. */
export function FormationRowActions({ id, name, href, status, registrationCount, pages = [] }: { id: number; name: string; href: string; status: string; registrationCount: number; pages?: { pageId: string; name: string }[] }) {
  // Plusieurs pages reliées : on choisit où publier.
  const [pageId, setPageId] = useState(pages[0]?.pageId ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.message ?? "Action impossible. Réessayez.");
    });

  const btn = "border border-line px-3 py-1.5 text-xs tracking-[0.1em] uppercase transition-colors hover:border-bone/50 disabled:opacity-50";

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2 sm:justify-end" aria-busy={pending}>
        <Link href={`/admin/formations/${id}`} className={`${btn} border-gold text-gold`}>Modifier</Link>
        {status === "published" ? (
          <>
            <Link href={href} target="_blank" className={btn}>Voir</Link>
            {pages.length > 1 && (
              <select value={pageId} onChange={(e) => setPageId(e.target.value)} aria-label="Page Facebook où publier" className="min-h-8 border border-line bg-ink px-2 text-xs text-bone">
                {pages.map((p) => <option key={p.pageId} value={p.pageId}>{p.name}</option>)}
              </select>
            )}
            <button
              type="button"
              disabled={pending}
              title="Publier un post sur la page Facebook avec le lien de cette formation"
              onClick={() => {
                const message = window.prompt(`Texte du post Facebook pour « ${name} » (laisser vide : nom, accroche et lien de la fiche) :`, "");
                if (message === null) return;
                startTransition(async () => {
                  setError(null);
                  setPosted(null);
                  const res = await publishFormationOnFacebookAction(id, message.trim(), pageId || undefined);
                  if (res.ok) setPosted(res.url);
                  else setError(res.error);
                });
              }}
              className={`${btn} border-[#0a7cff]/60 text-[#5aa7ff]`}
            >
              Facebook
            </button>
            <button type="button" disabled={pending} onClick={() => run(() => setFormationStatus(id, "draft"))} className={btn}>Dépublier</button>
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => run(() => setFormationStatus(id, "published"))} className={btn}>Publier</button>
        )}
        {status !== "archived" && (
          <button type="button" disabled={pending} onClick={() => run(() => setFormationStatus(id, "archived"))} className={btn}>Archiver</button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const warning = registrationCount
              ? `« ${name} » a ${registrationCount} demande(s) d'inscription : elle ne peut pas être supprimée, archivez-la plutôt.`
              : `Supprimer définitivement « ${name} » et ses créneaux ? Cette action est irréversible.`;
            if (registrationCount) return setError(warning);
            if (window.confirm(warning)) run(() => deleteFormation(id));
          }}
          className={`${btn} text-red-300 hover:border-red-400/60`}
        >
          Supprimer
        </button>
      </div>
      {pending && <p className="text-xs text-mist">Enregistrement…</p>}
      {posted && (
        <p role="status" className="text-xs text-emerald-300">
          Publié sur la page.{" "}
          <a href={posted} target="_blank" rel="noreferrer" className="underline">Voir le post</a>
        </p>
      )}
      {error && <p role="alert" className="max-w-sm text-right text-xs text-red-300">{error}</p>}
    </div>
  );
}
