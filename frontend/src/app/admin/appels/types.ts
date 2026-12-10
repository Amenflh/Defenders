export type CallStatus = "a_appeler" | "pas_de_reponse" | "rappeler" | "interesse" | "inscrit" | "pas_interesse";

export const STATUS: Record<CallStatus, { label: string; tone: string }> = {
  a_appeler: { label: "À appeler", tone: "border-gold/60 text-gold" },
  pas_de_reponse: { label: "Pas de réponse", tone: "border-amber-400/60 text-amber-300" },
  rappeler: { label: "Rappeler", tone: "border-sky-400/60 text-sky-300" },
  interesse: { label: "Intéressé", tone: "border-violet-400/60 text-violet-300" },
  inscrit: { label: "Inscrit", tone: "border-emerald-500/60 text-emerald-400" },
  pas_interesse: { label: "Pas intéressé", tone: "border-line text-mist" },
};
export const STATUS_KEYS = Object.keys(STATUS) as CallStatus[];

export type Lead = {
  id: number;
  phone: string;
  name: string;
  source: string;
  status: CallStatus;
  callbackAt: string | null;
  note: string;
  interest: string;
  attempts: number;
  lastCallAt: string | null;
  createdAt: string;
  conversationId: number | null;
  registrationId: string | null;
  assignee: { id: number; name: string } | null;
  conversation: { channel: string; needsReply: boolean; metaAccountId: string | null } | null;
  registration: { sourcePageId: string | null } | null;
};

export type CallEvent = { id: number; status: CallStatus | null; note: string; createdAt: string; author: { name: string } | null };

export type LeadList = {
  leads: Lead[];
  total: number;
  page: number;
  pages: number;
  counts: Record<CallStatus, number>;
  due: number;
  overdue: number;
  team: { id: number; name: string }[];
  sources: Record<string, string>;
};

export type AdStatRow = { ad: string | null; source: string; total: number; interested: number; registered: number; firstAt: string; lastAt: string };

type Texts = { fr: string; en: string; ar: string };
export type CallCenterSettings = { autoReply: boolean; ask: Texts; thanks: Texts };
