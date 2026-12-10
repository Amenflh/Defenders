"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deletePostAction, setPostStatusAction } from "./actions";

/** Actions rapides d'un article : modifier, voir, publier / dépublier, supprimer. */
export function PostRowActions({ id, slug, status, title }: { id: number; slug: string; status: "draft" | "published"; title: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.message ?? "Action impossible.");
    });
  const btn = "flex min-h-10 items-center border border-line px-3 text-xs uppercase tracking-[0.1em] transition-colors hover:border-bone/50 disabled:opacity-50";

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2 sm:justify-end" aria-busy={pending}>
        <Link href={`/admin/blog/${id}`} className={`${btn} border-gold text-gold`}>Modifier</Link>
        {status === "published" && <Link href={`/blog/${slug}`} target="_blank" className={btn}>Voir</Link>}
        <button type="button" disabled={pending} className={btn} onClick={() => run(() => setPostStatusAction(id, status === "published" ? "draft" : "published"))}>
          {status === "published" ? "Dépublier" : "Publier"}
        </button>
        <button type="button" disabled={pending} className={`${btn} text-red-300 hover:border-red-400/60`}
          onClick={() => window.confirm(`Supprimer définitivement « ${title} » ?`) && run(() => deletePostAction(id))}>
          Supprimer
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
