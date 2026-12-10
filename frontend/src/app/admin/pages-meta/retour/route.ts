import { NextResponse, type NextRequest } from "next/server";
import { apiFetch, publicOrigin } from "@/lib/session";

/** Retour de Facebook : vérifie l'état, l'API échange le code contre les jetons des pages. */
export async function GET(request: NextRequest) {
  const origin = await publicOrigin();
  const back = (query: string) => {
    const res = NextResponse.redirect(`${origin}/admin/pages-meta?${query}`);
    res.cookies.delete({ name: "dfa_meta_state", path: "/admin/pages-meta" });
    return res;
  };
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  if (params.get("error")) return back("erreur=annule");
  if (!code || !state || state !== request.cookies.get("dfa_meta_state")?.value) return back("erreur=etat");
  const res = await apiFetch("/api/admin/meta/pages/oauth", {
    method: "POST",
    body: JSON.stringify({ code, redirectUri: `${origin}/admin/pages-meta/retour` }),
  }).catch(() => null);
  if (!res?.ok) return back(`erreur=${res?.status === 403 ? "droit" : "facebook"}`);
  const { found } = (await res.json()) as { found: number };
  return back(`trouvees=${found}`);
}
