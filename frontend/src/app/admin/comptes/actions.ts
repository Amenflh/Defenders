"use server";

import { redirect } from "next/navigation";
import { apiFetch, teamLoginUrl } from "@/lib/session";

export type TeamMember = {
  id: number;
  name: string;
  email: string;
  role: "admin" | "staff";
  permissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
};

export type TeamResult = { ok: true; member?: TeamMember } | { ok: false; error: string; fields?: Record<string, string[]> };

async function send(path: string, method: string, body?: unknown): Promise<TeamResult> {
  const res = await apiFetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  if (res?.status === 401) redirect(teamLoginUrl("/admin/comptes"));
  if (!res) return { ok: false, error: "Service indisponible. Réessayez dans un instant." };
  if (res.status === 204) return { ok: true };
  const data = (await res.json().catch(() => null)) as { member?: TeamMember; error?: string; errors?: Record<string, string[]> } | null;
  if (res.ok) return { ok: true, member: data?.member };
  const fields = data?.errors;
  const first = fields ? Object.values(fields).flat()[0] : undefined;
  return { ok: false, error: first ?? data?.error ?? "Opération refusée.", fields };
}

export async function createMemberAction(input: { name: string; email: string; password: string; role: "admin" | "staff"; permissions: string[] }) {
  return send("/api/admin/team", "POST", input);
}

export async function updateMemberAction(id: number, input: Partial<{ name: string; role: "admin" | "staff"; permissions: string[]; password: string }>) {
  return send(`/api/admin/team/${id}`, "PATCH", input);
}

export async function deleteMemberAction(id: number) {
  return send(`/api/admin/team/${id}`, "DELETE");
}
