import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { apiFetch, publicOrigin } from "@/lib/session";

/** Droits demandés à Facebook : pages, messages Messenger et Instagram, formulaires de publicités, publication. */
const SCOPES = [
  "pages_show_list",
  "pages_manage_metadata",
  "pages_messaging",
  "pages_read_engagement",
  "pages_manage_posts",
  "leads_retrieval",
  "instagram_basic",
  "instagram_manage_messages",
  "business_management",
].join(",");

/** « Connecter avec Facebook » : part vers la fenêtre de connexion de Facebook (état anti-falsification en cookie). */
export async function GET() {
  const origin = await publicOrigin();
  const res = await apiFetch("/api/admin/meta/pages").catch(() => null);
  if (!res?.ok) return NextResponse.redirect(`${origin}/admin/pages-meta?erreur=${res?.status === 403 ? "droit" : "api"}`);
  const { appId } = (await res.json()) as { appId: string };
  if (!appId) return NextResponse.redirect(`${origin}/admin/pages-meta?erreur=app`);
  const state = randomBytes(24).toString("hex");
  const dialog = new URL("https://www.facebook.com/v24.0/dialog/oauth");
  dialog.search = new URLSearchParams({ client_id: appId, redirect_uri: `${origin}/admin/pages-meta/retour`, state, scope: SCOPES, response_type: "code" }).toString();
  const redirect = NextResponse.redirect(dialog.toString());
  redirect.cookies.set("dfa_meta_state", state, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), path: "/admin/pages-meta", maxAge: 600 });
  return redirect;
}
