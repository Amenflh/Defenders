"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addTokenAction, removePageAction, togglePageAction } from "./actions";

export type MetaPageRow = {
  id: number;
  pageId: string;
  name: string;
  pictureUrl: string;
  instagramId: string | null;
  instagramUsername: string;
  enabled: boolean;
  subscribed: boolean;
  lastError: string;
};

const btn = "flex min-h-10 items-center justify-center border border-line px-3 text-xs uppercase tracking-[0.1em] text-mist transition-colors hover:border-bone/50 hover:text-bone disabled:opacity-50";

/** Pages trouvées : cocher celles que le site utilise, retirer les autres. */
export function PagesList({ pages }: { pages: MetaPageRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.message ?? "Action impossible.");
      router.refresh();
    });

  return (
    <div>
      {error && <p role="alert" className="mb-3 text-sm text-red-300">{error}</p>}
      <ul className="divide-y divide-line border border-line" aria-busy={pending}>
        {pages.map((page) => (
          <li key={page.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-4">
              <input type="checkbox" checked={page.enabled} disabled={pending} onChange={(e) => run(() => togglePageAction(page.id, e.target.checked))}
                className="size-5 shrink-0 accent-[var(--color-gold)]" aria-label={`Utiliser la page ${page.name}`} />
              {page.pictureUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={page.pictureUrl} alt="" className="size-12 shrink-0 rounded-full border border-line object-cover" />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-full border border-line text-sm text-gold">{page.name.slice(0, 1)}</span>
              )}
              <span className="min-w-0">
                <span className="block truncate font-semibold text-bone">{page.name}</span>
                <span className="mt-0.5 block text-xs text-mist">
                  Facebook · Messenger{page.instagramId ? <> · Instagram <span className="text-bone">@{page.instagramUsername}</span></> : " · pas de compte Instagram relié à cette page"}
                </span>
                <span className="mt-1 block text-xs">
                  {!page.enabled ? <span className="text-mist">Non utilisée par le site</span>
                    : page.lastError.startsWith("Connexion expirée") ? <span className="text-red-300">● Messages et formulaires bloqués</span>
                    : page.subscribed ? <span className="text-emerald-400">● Messages et formulaires reçus</span>
                    : <span className="text-amber-300">● Utilisée, mais l&apos;abonnement aux messages a échoué</span>}
                </span>
                {page.lastError && <span role="alert" className="mt-1 block text-xs text-red-300">{page.lastError}</span>}
              </span>
            </label>
            <button type="button" disabled={pending} className={`${btn} text-red-300 hover:border-red-400/60`}
              onClick={() => window.confirm(`Retirer « ${page.name} » du site ? Les conversations déjà reçues restent.`) && run(() => removePageAction(page.id))}>
              Retirer
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Jeton collé : utilisateur système du Business Manager (recommandé, n'expire pas) ou jeton d'une page. */
export function TokenForm() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await addTokenAction(token.trim());
          setMessage(res.ok ? { text: `${res.found} page(s) trouvée(s). Cochez celles à utiliser.`, error: false } : { text: res.message ?? "Jeton refusé.", error: true });
          if (res.ok) {
            setToken("");
            router.refresh();
          }
        });
      }}
    >
      <label className="sr-only" htmlFor="meta-token">Jeton d&apos;accès</label>
      <input id="meta-token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="EAAB… (jeton d'accès)" dir="ltr"
        className="min-h-11 min-w-0 flex-1 border border-line bg-ink px-3 text-sm text-bone placeholder:text-mist/60 focus:border-gold focus:outline-none" />
      <button type="submit" disabled={pending || token.trim().length < 20} className="min-h-11 border border-gold px-4 text-xs uppercase tracking-wider text-gold hover:bg-gold hover:text-ink disabled:opacity-50">
        {pending ? "Vérification…" : "Ajouter les pages"}
      </button>
      {message && <p role={message.error ? "alert" : "status"} className={`text-sm sm:self-center ${message.error ? "text-red-300" : "text-emerald-400"}`}>{message.text}</p>}
    </form>
  );
}
