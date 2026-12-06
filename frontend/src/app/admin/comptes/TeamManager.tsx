"use client";

import { useState, useTransition } from "react";
import { dateFmt } from "@/lib/labels";
import { PERMISSIONS, PERMISSION_KEYS, ROLE_PRESETS, type Permission } from "@/lib/permissions";
import { createMemberAction, deleteMemberAction, updateMemberAction, type TeamMember } from "./actions";

type Draft = { id: number | null; name: string; email: string; password: string; role: "admin" | "staff"; permissions: Permission[] };
const EMPTY: Draft = { id: null, name: "", email: "", password: "", role: "staff", permissions: [] };

const field = "mt-2 block w-full border border-line bg-ink-2 px-3 py-3 text-bone outline-none focus:border-gold";

/** Création des comptes de l'équipe, rôle et droits de chacun, mot de passe et suppression. */
export function TeamManager({ initial, meId, loginUrl }: { initial: TeamMember[] | null; meId: number; loginUrl: string }) {
  const [members, setMembers] = useState(initial ?? []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!initial) return <p role="alert" className="text-sm text-red-300">Les comptes de l&apos;équipe n&apos;ont pas pu être chargés. Réessayez.</p>;

  const edit = (member: TeamMember) => {
    setError(null);
    setNotice(null);
    setDraft({ id: member.id, name: member.name, email: member.email, password: "", role: member.role, permissions: member.permissions as Permission[] });
  };
  const toggle = (key: Permission) =>
    setDraft((d) => d && { ...d, permissions: d.permissions.includes(key) ? d.permissions.filter((p) => p !== key) : [...d.permissions, key] });

  const save = () => {
    if (!draft) return;
    setError(null);
    startTransition(async () => {
      const result = draft.id
        ? await updateMemberAction(draft.id, { name: draft.name, role: draft.role, permissions: draft.permissions, ...(draft.password ? { password: draft.password } : {}) })
        : await createMemberAction({ name: draft.name, email: draft.email, password: draft.password, role: draft.role, permissions: draft.permissions });
      if (!result.ok || !result.member) {
        setError(result.ok ? "Opération refusée." : result.error);
        return;
      }
      const saved = result.member;
      setMembers((list) => (draft.id ? list.map((m) => (m.id === saved.id ? saved : m)) : [...list, saved]));
      setNotice(draft.id ? `Compte de ${saved.name} mis à jour.` : `Compte créé. Donnez à ${saved.name} son e-mail, son mot de passe et l'adresse de connexion de l'équipe.`);
      setDraft(null);
    });
  };

  const remove = (member: TeamMember) => {
    if (!window.confirm(`Supprimer le compte de ${member.name} ? Son accès est coupé immédiatement.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteMemberAction(member.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMembers((list) => list.filter((m) => m.id !== member.id));
      setNotice(`Compte de ${member.name} supprimé.`);
    });
  };

  return (
    <div className="max-w-5xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-gold">Réglages</p>
          <h2 className="mt-2 font-display text-2xl uppercase text-bone">Comptes de l&apos;équipe</h2>
          <p className="mt-2 max-w-2xl text-sm text-mist">
            Chaque membre ne voit que les rubriques cochées. Adresse de connexion de l&apos;équipe, à ne communiquer qu&apos;à elle (les clients se connectent par /login) :
            <span className="mt-1 block w-fit max-w-full break-all border border-line bg-ink-2 px-2 py-1 font-mono text-xs text-bone">{loginUrl}</span>
          </p>
        </div>
        {!draft && (
          <button type="button" className="btn btn-primary shrink-0" onClick={() => { setError(null); setNotice(null); setDraft(EMPTY); }}>
            Ajouter un membre
          </button>
        )}
      </div>

      {notice && <p role="status" className="mb-4 border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-bone">{notice}</p>}
      {error && <p role="alert" className="mb-4 border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      {draft && (
        <form
          className="mb-8 border border-line bg-ink-2 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <h3 className="font-display text-lg uppercase text-bone">{draft.id ? `Modifier ${draft.name}` : "Nouveau membre"}</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-mist">Nom complet
              <input required minLength={2} maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={field} />
            </label>
            <label className="text-sm text-mist">E-mail de connexion
              <input required type="email" disabled={!!draft.id} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className={`${field} disabled:opacity-60`} />
            </label>
            <label className="text-sm text-mist">{draft.id ? "Nouveau mot de passe (vide : inchangé)" : "Mot de passe"}
              <input
                type="text"
                autoComplete="new-password"
                required={!draft.id}
                minLength={8}
                value={draft.password}
                onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                className={field}
              />
              <span className="mt-1 block text-xs">8 caractères minimum, avec au moins une lettre et un chiffre. Un nouveau mot de passe déconnecte le membre.</span>
            </label>
            <label className="text-sm text-mist">Rôle
              <select value={draft.role} disabled={draft.id === meId} onChange={(e) => setDraft({ ...draft, role: e.target.value === "admin" ? "admin" : "staff" })} className={`${field} disabled:opacity-60`}>
                <option value="staff">Membre de l&apos;équipe (droits choisis)</option>
                <option value="admin">Administrateur (tous les droits + gestion de l&apos;équipe)</option>
              </select>
            </label>
          </div>

          {draft.role === "staff" && (
            <fieldset className="mt-6">
              <legend className="text-sm font-medium text-bone">Droits</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="self-center text-xs text-mist">Rôles prêts à l&apos;emploi :</span>
                {ROLE_PRESETS.map((preset) => (
                  <button key={preset.label} type="button" onClick={() => setDraft({ ...draft, permissions: [...preset.permissions] })} className="border border-line px-3 py-1.5 text-xs text-mist hover:border-gold hover:text-gold">
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {PERMISSION_KEYS.map((key) => (
                  <label key={key} className={`flex cursor-pointer gap-3 border p-3 text-sm ${draft.permissions.includes(key) ? "border-gold/70 bg-gold/5" : "border-line"}`}>
                    <input type="checkbox" checked={draft.permissions.includes(key)} onChange={() => toggle(key)} className="mt-0.5 size-4 shrink-0 accent-[var(--color-gold)]" />
                    <span>
                      <span className="block text-bone">{PERMISSIONS[key].label}</span>
                      <span className="block text-xs text-mist">{PERMISSIONS[key].hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {draft.permissions.length === 0 && <p className="mt-2 text-xs text-mist">Sans aucun droit, le membre peut se connecter mais ne voit aucune rubrique.</p>}
            </fieldset>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Enregistrement..." : draft.id ? "Enregistrer" : "Créer le compte"}</button>
            <button type="button" className="border border-line px-4 py-2 text-xs uppercase tracking-wider text-mist hover:text-bone" onClick={() => setDraft(null)}>Annuler</button>
          </div>
        </form>
      )}

      <ul className="space-y-3">
        {members.map((member) => (
          <li key={member.id} className="flex flex-col gap-3 border border-line bg-ink-2 p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-bone">
                {member.name} {member.id === meId && <span className="text-xs text-mist">(vous)</span>}
                <span className={`ms-2 rounded-sm border px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-wider ${member.role === "admin" ? "border-gold/60 text-gold" : "border-line text-mist"}`}>
                  {member.role === "admin" ? "Administrateur" : "Équipe"}
                </span>
              </p>
              <p className="truncate text-sm text-mist">{member.email}</p>
              <p className="mt-2 text-xs text-mist">
                {member.role === "admin"
                  ? "Tous les droits."
                  : member.permissions.length
                    ? member.permissions.map((p) => PERMISSIONS[p as Permission]?.label ?? p).join(" · ")
                    : "Aucun droit."}
              </p>
              <p className="mt-1 text-xs text-mist/80">{member.lastLoginAt ? `Dernière connexion : ${dateFmt.format(new Date(member.lastLoginAt))}` : "Jamais connecté"}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" onClick={() => edit(member)} className="border border-line px-3 py-2 text-xs uppercase tracking-wider text-mist hover:border-gold hover:text-gold">Modifier</button>
              {member.id !== meId && (
                <button type="button" disabled={pending} onClick={() => remove(member)} className="border border-red-500/40 px-3 py-2 text-xs uppercase tracking-wider text-red-300 hover:bg-red-500/10 disabled:opacity-50">Supprimer</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
