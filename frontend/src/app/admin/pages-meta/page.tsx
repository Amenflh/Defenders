import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { apiFetch } from "@/lib/session";
import { PagesList, TokenForm, type MetaPageRow } from "./PagesManager";

export const metadata: Metadata = { title: "Pages Facebook & Instagram · Espace admin" };

const ERRORS: Record<string, string> = {
  annule: "Connexion annulée sur Facebook.",
  etat: "La connexion a expiré ou a été ouverte dans un autre onglet. Recommencez.",
  facebook: "Facebook a refusé la connexion. Recommencez ; vérifiez que l'adresse de retour est autorisée dans l'application Meta.",
  droit: "Votre compte n'a pas le droit « Paramètres ».",
  app: "META_APP_ID manque sur le serveur : utilisez un jeton d'accès ci-dessous, ou ajoutez-le.",
  api: "L'API ne répond pas.",
};

export default async function MetaPagesPage({ searchParams }: { searchParams: Promise<{ trouvees?: string; erreur?: string }> }) {
  const [res, { trouvees, erreur }] = await Promise.all([apiFetch("/api/admin/meta/pages").catch(() => null), searchParams]);
  if (res?.status === 401) redirect("/login?next=/admin/pages-meta");
  if (res?.status === 403) return <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">{ERRORS.droit}</p>;
  const data = res?.ok ? ((await res.json()) as { pages: MetaPageRow[]; appId: string; envPage: boolean; webhookReady: boolean }) : null;

  return (
    <section className="space-y-8">
      <div>
        <p className="eyebrow text-gold">Réglages</p>
        <h1 className="mt-2 font-display text-2xl uppercase text-bone">Pages Facebook &amp; Instagram</h1>
        <p className="mt-2 max-w-3xl text-sm text-mist">
          Reliez toutes vos pages Facebook et leurs comptes Instagram. Les messages de chaque page arrivent dans la même boîte, avec le nom de la page ;
          la réponse part de la page qui a reçu le message. Les formulaires des publicités de chaque page arrivent aussi dans le centre d&apos;appel.
        </p>
      </div>

      {trouvees && <p role="status" className="border border-emerald-500/50 bg-emerald-500/10 p-4 text-sm">{trouvees} page(s) trouvée(s). Cochez celles que le site doit utiliser.</p>}
      {erreur && <p role="alert" className="border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-200">{ERRORS[erreur] ?? "Connexion impossible."}</p>}

      {data === null ? (
        <p role="alert" className="border border-red-400/40 bg-red-500/10 p-6 text-red-200">{ERRORS.api}</p>
      ) : (
        <>
          <section className="border border-line bg-ink-2/40 p-5 sm:p-6">
            <h2 className="font-display text-xl uppercase text-bone">1. Connecter</h2>
            <p className="mt-1 mb-5 max-w-3xl text-sm text-mist">
              Connectez-vous avec le compte Facebook administrateur des pages : toutes ses pages sont proposées. Plusieurs comptes ? Recommencez avec chacun.
              Un compte Instagram n&apos;apparaît que s&apos;il est relié à une page Facebook (Business Manager › Comptes Instagram).
            </p>
            {data.appId ? (
              // Lien complet voulu : la route redirige vers Facebook (OAuth), ce n'est pas une page Next.js.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a href="/admin/pages-meta/connecter" className="inline-flex min-h-11 items-center gap-2 bg-[#1877f2] px-5 text-sm font-semibold text-white hover:bg-[#166fe5]">
                Connecter avec Facebook
              </a>
            ) : (
              <p className="text-sm text-amber-300">Bouton indisponible : ajoutez META_APP_ID sur le serveur, ou utilisez un jeton ci-dessous.</p>
            )}
            <details className="mt-5">
              <summary className="cursor-pointer text-xs text-mist underline">Ajouter avec un jeton d&apos;accès (utilisateur système du Business Manager)</summary>
              <div className="mt-3"><TokenForm /></div>
            </details>
            {!data.webhookReady && (
              <p className="mt-4 text-xs text-amber-300">MESSENGER_APP_SECRET ou MESSENGER_VERIFY_TOKEN manque : les messages ne peuvent pas être reçus.</p>
            )}
          </section>

          <section className="border border-line bg-ink-2/40 p-5 sm:p-6">
            <h2 className="font-display text-xl uppercase text-bone">2. Choisir les pages</h2>
            <p className="mt-1 mb-5 max-w-3xl text-sm text-mist">
              Cochez les pages à utiliser. Une page cochée reçoit ses messages et ses formulaires ici et peut publier les formations.
            </p>
            {data.pages.length === 0 ? (
              <p className="border border-dashed border-line p-6 text-center text-sm text-mist">
                Aucune page reliée ici.{data.envPage ? " Le site utilise pour l'instant la page configurée sur le serveur (une seule)." : ""}
              </p>
            ) : (
              <PagesList pages={data.pages} />
            )}
          </section>
        </>
      )}
    </section>
  );
}
