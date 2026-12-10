"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LOCALE_LABELS } from "@/lib/i18n/config";
import { addLeadAction, deleteLeadAction, leadHistoryAction, saveCallSettingsAction, updateLeadAction, type LeadUpdate } from "./actions";
import { STATUS, STATUS_KEYS, type CallCenterSettings, type CallEvent, type CallStatus, type Lead } from "./types";

const input = "w-full border border-line bg-ink px-3 py-2.5 text-sm text-bone placeholder:text-mist/60 focus:border-gold focus:outline-none";
const btn = "flex min-h-10 items-center justify-center border border-line px-3 text-xs uppercase tracking-[0.1em] text-mist transition-colors hover:border-bone/50 hover:text-bone disabled:opacity-50";

const dateTime = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" });
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
/** Rappel proposé : demain à 10 h. */
const tomorrowAt10 = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d.toISOString());
};
const waLink = (phone: string) => (phone.startsWith("+") ? `https://wa.me/${phone.slice(1)}` : null);
const prettyPhone = (phone: string) =>
  phone.startsWith("+216") && phone.length === 12 ? `+216 ${phone.slice(4, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}` : phone;

/** Un contact : appeler, noter le résultat, programmer un rappel, attribuer, historique. */
export function LeadRow({ lead, team, sources, page }: { lead: Lead; team: { id: number; name: string }[]; sources: Record<string, string>; page?: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const [outcome, setOutcome] = useState<CallStatus>("pas_de_reponse");
  const [callback, setCallback] = useState(toLocalInput(lead.callbackAt) || tomorrowAt10());
  const [note, setNote] = useState("");
  const [history, setHistory] = useState<CallEvent[] | null | "loading">(null);

  const run = (changes: LeadUpdate, done?: () => void) =>
    startTransition(async () => {
      setError(null);
      const res = await updateLeadAction(lead.id, changes);
      if (!res.ok) return setError(res.message ?? "Action impossible.");
      done?.();
      router.refresh();
    });

  const saveCall = () =>
    run(
      { called: true, status: outcome, note: note.trim(), callbackAt: outcome === "rappeler" ? new Date(callback).toISOString() : null },
      () => {
        setLogging(false);
        setNote("");
      },
    );

  const overdue = lead.status === "rappeler" && lead.callbackAt && new Date(lead.callbackAt) < new Date();
  const wa = waLink(lead.phone);

  return (
    <li className={`border bg-ink-2/40 p-4 ${overdue ? "border-red-400/50" : "border-line"}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Contact */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`border px-2 py-0.5 ${STATUS[lead.status].tone}`}>{STATUS[lead.status].label}</span>
            {lead.status === "rappeler" && lead.callbackAt && (
              <span className={overdue ? "font-semibold text-red-300" : "text-sky-300"}>{overdue ? "En retard · " : ""}{dateTime(lead.callbackAt)}</span>
            )}
            <span className="border border-line px-2 py-0.5 text-mist">{sources[lead.source] ?? lead.source}{page ? ` · ${page}` : ""}</span>
            {lead.conversation?.needsReply && <span className="border border-red-400/60 px-2 py-0.5 text-red-300">Message sans réponse</span>}
          </div>
          <p className="mt-2 truncate text-base font-semibold text-bone">{lead.name || "Sans nom"}</p>
          <a href={`tel:${lead.phone}`} dir="ltr" className="mt-0.5 inline-block font-display text-xl tracking-wide text-gold hover:text-bone">{prettyPhone(lead.phone)}</a>
          {lead.interest && <p className="mt-1 text-sm text-mist">Intéressé par : <span className="text-bone">{lead.interest}</span></p>}
          {lead.note && <p className="mt-1 text-sm text-mist">Note : <span className="text-bone">{lead.note}</span></p>}
          <p className="mt-2 text-xs text-mist">
            Ajouté le {dateTime(lead.createdAt)} · {lead.attempts} appel{lead.attempts > 1 ? "s" : ""}
            {lead.lastCallAt ? ` · dernier le ${dateTime(lead.lastCallAt)}` : ""}
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2 lg:w-80">
          <div className="grid grid-cols-2 gap-2">
            <a href={`tel:${lead.phone}`} className={`${btn} border-gold text-gold`}>Appeler</a>
            {wa ? <a href={wa} target="_blank" rel="noreferrer" className={`${btn} border-[#1fa855]/60 text-[#4ade80]`}>WhatsApp</a> : <span />}
          </div>
          <button type="button" disabled={pending} onClick={() => setLogging((v) => !v)} aria-expanded={logging} className={`${btn} bg-gold/10`}>
            {logging ? "Annuler" : "J'ai appelé : noter le résultat"}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <label className="sr-only" htmlFor={`status-${lead.id}`}>Statut</label>
            <select id={`status-${lead.id}`} value={lead.status} disabled={pending}
              onChange={(e) => {
                const status = e.target.value as CallStatus;
                if (status === "rappeler") { setOutcome("rappeler"); setLogging(true); return; }
                run({ status });
              }}
              className="min-h-10 border border-line bg-ink px-2 text-xs text-bone">
              {STATUS_KEYS.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select>
            <label className="sr-only" htmlFor={`assignee-${lead.id}`}>Responsable</label>
            <select id={`assignee-${lead.id}`} value={lead.assignee?.id ?? ""} disabled={pending}
              onChange={(e) => run({ assigneeId: e.target.value ? Number(e.target.value) : null })}
              className="min-h-10 border border-line bg-ink px-2 text-xs text-bone">
              <option value="">Personne</option>
              {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {logging && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-2 text-xs uppercase tracking-wider text-mist">Résultat de l&apos;appel</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Résultat de l'appel">
            {(["pas_de_reponse", "rappeler", "interesse", "inscrit", "pas_interesse"] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={outcome === s} onClick={() => setOutcome(s)}
                className={`min-h-10 border px-3 text-xs ${outcome === s ? "border-gold bg-gold text-ink" : "border-line text-mist hover:text-bone"}`}>
                {STATUS[s].label}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
            <label className="block text-xs text-mist">Note (facultatif)
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Ex. veut la session de mars, rappeler après 18 h" className={`${input} mt-1`} />
            </label>
            {outcome === "rappeler" && (
              <label className="block text-xs text-mist">Rappeler le
                <input type="datetime-local" value={callback} onChange={(e) => setCallback(e.target.value)} className={`${input} mt-1`} />
              </label>
            )}
            <button type="button" disabled={pending || (outcome === "rappeler" && !callback)} onClick={saveCall} className="min-h-11 bg-gold px-5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-bone disabled:opacity-50">
              {pending ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
        <button type="button" className="text-mist underline hover:text-bone" aria-expanded={!!history && history !== "loading"}
          onClick={() => {
            if (history && history !== "loading") return setHistory(null);
            setHistory("loading");
            void leadHistoryAction(lead.id).then((events) => setHistory(events ?? []));
          }}>
          {history && history !== "loading" ? "Masquer l'historique" : "Historique"}
        </button>
        <button type="button" disabled={pending} className="text-red-300/80 underline hover:text-red-300"
          onClick={() => window.confirm(`Retirer ${lead.name || lead.phone} du centre d'appel ?`) && startTransition(async () => {
            const res = await deleteLeadAction(lead.id);
            if (res.ok) router.refresh(); else setError(res.message ?? "Suppression impossible.");
          })}>
          Retirer
        </button>
        {error && <span role="alert" className="text-red-300">{error}</span>}
      </div>
      {history === "loading" && <p className="mt-2 text-xs text-mist">Chargement…</p>}
      {history && history !== "loading" && (
        <ol className="mt-3 space-y-2 border-s border-line ps-4 text-xs">
          {history.length === 0 && <li className="text-mist">Aucun historique.</li>}
          {history.map((event) => (
            <li key={event.id}>
              <span className="text-mist">{dateTime(event.createdAt)}{event.author ? ` · ${event.author.name}` : " · automatique"}</span>
              {event.status && <span className={`ms-2 border px-1.5 ${STATUS[event.status].tone}`}>{STATUS[event.status].label}</span>}
              {event.note && <p className="mt-0.5 text-bone">{event.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

/** Ajout d'un numéro à la main (appel reçu, rencontre au club…). */
export function AddLeadForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ phone: "", name: "", interest: "", note: "" });
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="min-h-11 bg-gold px-5 text-xs font-semibold uppercase tracking-[0.12em] text-ink hover:bg-bone">+ Ajouter un numéro</button>;
  }
  return (
    <form
      className="w-full basis-full border border-line bg-ink-2/60 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          setError(null);
          const res = await addLeadAction(form);
          if (!res.ok) return setError(res.message ?? "Ajout impossible.");
          setForm({ phone: "", name: "", interest: "", note: "" });
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-xs text-mist">Téléphone *
          <input required dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="22 123 456 ou +33…" className={`${input} mt-1`} />
        </label>
        <label className="block text-xs text-mist">Nom
          <input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={120} className={`${input} mt-1`} />
        </label>
        <label className="block text-xs text-mist">Intéressé par
          <input value={form.interest} onChange={(e) => set("interest", e.target.value)} maxLength={200} placeholder="Ex. Pilates" className={`${input} mt-1`} />
        </label>
        <label className="block text-xs text-mist">Note
          <input value={form.note} onChange={(e) => set("note", e.target.value)} maxLength={2000} className={`${input} mt-1`} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="min-h-11 bg-gold px-5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-bone disabled:opacity-50">{pending ? "Ajout…" : "Ajouter"}</button>
        <button type="button" onClick={() => setOpen(false)} className={btn}>Annuler</button>
        {error && <span role="alert" className="text-sm text-red-300">{error}</span>}
      </div>
    </form>
  );
}

/** Réponse automatique sur Messenger et Instagram : demande du numéro, puis remerciement. */
export function AutoReplySettings({ initial }: { initial: CallCenterSettings }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const dirty = JSON.stringify(value) !== saved;
  const setText = (group: "ask" | "thanks", lang: "fr" | "en" | "ar", text: string) => {
    setValue((v) => ({ ...v, [group]: { ...v[group], [lang]: text } }));
    setMessage(null);
  };

  return (
    <section className="mt-10 border border-line bg-ink-2/40 p-5 sm:p-6">
      <h2 className="font-display text-xl uppercase text-bone">Réponse automatique (Messenger et Instagram)</h2>
      <p className="mt-1 mb-5 max-w-3xl text-sm text-mist">
        Au premier message d&apos;un contact, le site lui demande son numéro, dans sa langue. S&apos;il l&apos;écrit, il arrive ici et reçoit un remerciement.
        S&apos;il écrit autre chose, la conversation passe « À répondre » en tête des messages : vous pouvez toujours répondre vous-même.
        WhatsApp n&apos;est pas concerné : le numéro est déjà connu.
      </p>
      <label className="mb-5 flex cursor-pointer items-start gap-3 text-sm text-bone">
        <input type="checkbox" checked={value.autoReply} onChange={(e) => { setValue((v) => ({ ...v, autoReply: e.target.checked })); setMessage(null); }} className="mt-1 size-4 accent-[var(--color-gold)]" />
        <span>Activer la réponse automatique</span>
      </label>
      <div className={`grid gap-5 lg:grid-cols-2 ${value.autoReply ? "" : "opacity-50"}`}>
        {(["ask", "thanks"] as const).map((group) => (
          <div key={group} className="space-y-3">
            <p className="text-xs uppercase tracking-wider text-gold">{group === "ask" ? "1. Demande du numéro" : "2. Remerciement (numéro reçu)"}</p>
            {(["fr", "ar", "en"] as const).map((lang) => (
              <label key={lang} className="block text-xs text-mist">{LOCALE_LABELS[lang].name}
                <textarea dir={lang === "ar" ? "rtl" : "ltr"} rows={2} maxLength={600} value={value[group][lang]} onChange={(e) => setText(group, lang, e.target.value)} className={`${input} mt-1 resize-y`} />
              </label>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending || !dirty}
          onClick={() => startTransition(async () => {
            const res = await saveCallSettingsAction(value);
            if (res.ok) setSaved(JSON.stringify(value));
            setMessage(res.ok ? { text: "Enregistré.", error: false } : { text: res.message ?? "Enregistrement impossible.", error: true });
          })}
          className="min-h-11 bg-gold px-5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-bone disabled:opacity-50">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </button>
        {message && <span role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-red-300" : "text-emerald-400"}`}>{message.text}</span>}
      </div>
    </section>
  );
}
