import { apiFetch } from "@/lib/session";

/** Export Excel du centre d'appel : relaie le CSV de l'API avec la session de l'équipe. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  query.delete("page");
  const res = await apiFetch(`/api/admin/appels/export.csv?${query}`).catch(() => null);
  if (!res?.ok) return new Response("Export impossible (session expirée ou API injoignable).", { status: res?.status ?? 502 });
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "text/csv; charset=utf-8",
      "Content-Disposition": res.headers.get("content-disposition") ?? 'attachment; filename="centre-appel.csv"',
      "Cache-Control": "no-store",
    },
  });
}
