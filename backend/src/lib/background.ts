import { waitUntil } from "@vercel/functions";

/**
 * Tâche lancée après la réponse (e-mails…). Sur Vercel, la fonction serait gelée dès la réponse envoyée :
 * waitUntil la garde en vie jusqu'à la fin de la tâche. Ailleurs (Node classique), simple promesse en arrière-plan.
 */
export function runInBackground(task: Promise<unknown>): void {
  waitUntil(task.catch((err) => console.error("[arrière-plan]", err)));
}
