"use server";

import { metaContext } from "@/lib/meta-context";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { isTeam } from "@/lib/permissions";
import { SESSION_COOKIE, TEAM_LOGIN_PATH, apiFetch, getCurrentUser, getSessionToken, homeFor, safeNext, type User } from "@/lib/session";

type SessionPayload = { token: string; expiresAt: string; user: User };

async function startSession({ token, expiresAt }: SessionPayload) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Mettre COOKIE_SECURE=true une fois le site servi en HTTPS.
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: new Date(expiresAt),
  });
}

/* ------------------------------ Connexion ------------------------------ */

export type LoginState = { error?: string; email?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  // Page de l'équipe ou /login des clients : l'API refuse un compte qui ne se connecte pas par cette page.
  const audience = formData.get("audience") === "team" ? "team" : "client";
  const E = (await getDictionary()).t.pages.auth.errors;
  if (!email || !password) return { error: E.missing, email };

  let res: Response;
  try {
    res = await apiFetch("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password, audience }) });
  } catch {
    return { error: E.unavailable, email };
  }
  if (res.status === 401 || res.status === 400) return { error: E.invalid, email };
  if (res.status === 429) return { error: E.tooMany, email };
  if (!res.ok) return { error: E.unavailable, email };

  const session = (await res.json()) as SessionPayload;
  await startSession(session);
  // Un client ne peut pas être renvoyé vers l'espace admin, ni l'équipe ailleurs que dans l'admin.
  const next = safeNext(formData.get("next"));
  const allowed = next && (audience === "team") === next.startsWith("/admin");
  redirect(allowed ? next : homeFor(session.user.role));
}

/* ------------------------------ Inscription ------------------------------ */

export type RegisterState = {
  error?: string;
  errors?: Partial<Record<"name" | "email" | "phone" | "password" | "confirm", string[]>>;
  values?: { name: string; email: string; phone: string };
};

export async function registerAction(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const values = {
    name: String(formData.get("name") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
  };
  const { locale, t } = await getDictionary();
  const E = t.pages.auth.errors;
  const password = String(formData.get("password") ?? "");
  if (password !== String(formData.get("confirm") ?? "")) {
    return { errors: { confirm: [E.mismatch] }, values };
  }

  let res: Response;
  try {
    res = await apiFetch("/api/auth/register", { method: "POST", body: JSON.stringify({ ...values, password, meta: await metaContext("/register") }) });
  } catch {
    return { error: E.unavailable, values };
  }
  if (res.status === 422 || res.status === 409) {
    const { errors } = (await res.json()) as { errors: RegisterState["errors"] };
    // Messages de l'API en français : en anglais et en arabe, message traduit par champ.
    if (locale === "fr" || !errors) return { errors, values };
    const translated: RegisterState["errors"] = {};
    for (const key of Object.keys(errors) as (keyof NonNullable<RegisterState["errors"]>)[]) {
      if (!errors[key]?.length) continue;
      const message = key === "email" ? (res.status === 409 ? E.emailTaken : E.email) : key === "confirm" ? E.mismatch : E[key];
      translated[key] = [message];
    }
    return { errors: translated, values };
  }
  if (res.status === 429) return { error: E.tooManyAccounts, values };
  if (!res.ok) return { error: E.unavailable, values };

  await startSession((await res.json()) as SessionPayload);
  // Retour à la page d'origine (ex. la discussion ouverte avant de créer le compte), jamais vers /admin.
  const next = safeNext(formData.get("next"));
  redirect(next && !next.startsWith("/admin") ? next : "/");
}

/* ------------------------------ Déconnexion ------------------------------ */

export async function logoutAction(): Promise<void> {
  // L'équipe revient à sa propre page de connexion, les clients à /login.
  const user = await getCurrentUser();
  if (await getSessionToken()) {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect(isTeam(user) ? TEAM_LOGIN_PATH : "/login");
}
