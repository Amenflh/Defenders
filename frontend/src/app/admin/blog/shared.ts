import "server-only";
import { listAdminFormations } from "../formations/data";
import { listAdminPosts } from "./data";

/** Formations (non archivées) et catégories déjà utilisées, proposées dans l'éditeur. */
export async function editorOptions() {
  const [formations, posts] = await Promise.all([listAdminFormations(), listAdminPosts()]);
  return {
    formations: (formations ?? []).filter((f) => f.status !== "archived").map((f) => ({ id: f.id, name: f.name, academy: String(f.academy ?? "fitness") })),
    categories: [...new Set((posts ?? []).map((p) => p.category).filter(Boolean))].sort(),
  };
}
