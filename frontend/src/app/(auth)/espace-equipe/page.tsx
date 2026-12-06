import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n/server";
import { safeNext } from "@/lib/session";
import { LoginForm } from "../login/LoginForm";

// Adresse connue de l'équipe seulement : aucun lien sur le site, pas d'indexation.
export const metadata: Metadata = {
  title: "Espace équipe",
  robots: { index: false, follow: false, nocache: true },
};

const COPY = {
  fr: { eyebrow: "Espace équipe", title: "Connexion", text: "Réservé à l'équipe. Votre compte est créé par l'administrateur." },
  en: { eyebrow: "Team area", title: "Sign in", text: "Team members only. Your account is created by the administrator." },
  ar: { eyebrow: "فضاء الفريق", title: "تسجيل الدخول", text: "مخصّص لفريق العمل. يُنشئ المسؤول حسابك." },
} as const;

/** Connexion de l'administrateur et des membres de l'équipe (les clients se connectent par /login). */
export default async function TeamLoginPage({ searchParams }: PageProps<"/espace-equipe">) {
  const [{ next }, { locale }] = await Promise.all([searchParams, getDictionary()]);
  const target = safeNext(next);
  const c = COPY[locale];
  return (
    <>
      <p className="eyebrow mb-3">{c.eyebrow}</p>
      <h1 className="font-display text-4xl tracking-wide uppercase">{c.title}</h1>
      <p className="mt-3 text-mist">{c.text}</p>
      <div className="mt-8">
        <LoginForm team next={target?.startsWith("/admin") ? target : undefined} />
      </div>
    </>
  );
}
