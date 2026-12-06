import type { Metadata } from "next";
import { TEAM_LOGIN_PATH, apiFetch, publicOrigin } from "@/lib/session";
import type { TeamMember } from "./actions";
import { TeamManager } from "./TeamManager";

export const metadata: Metadata = { title: "Comptes de l'équipe" };

/** Comptes de l'équipe et leurs droits (administrateur uniquement : le menu et l'API le vérifient). */
export default async function TeamPage() {
  const res = await apiFetch("/api/admin/team").catch(() => null);
  const data = res?.ok ? ((await res.json()) as { members: TeamMember[] }) : null;
  const me = await apiFetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)).catch(() => null) as { user: { id: number } } | null;
  return <TeamManager initial={data?.members ?? null} meId={me?.user.id ?? 0} loginUrl={`${await publicOrigin()}${TEAM_LOGIN_PATH}`} />;
}
