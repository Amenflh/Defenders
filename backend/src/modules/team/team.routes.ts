import { Router } from "express";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { prisma } from "../../lib/prisma.js";
import { requireAdmin } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { emailSchema, passwordSchema } from "../auth/auth.schemas.js";
import { hashPassword } from "../auth/auth.service.js";

const teamFields = { id: true, name: true, email: true, role: true, permissions: true, lastLoginAt: true, createdAt: true } as const;

const permissionsSchema = z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).transform((list) => [...new Set(list)]);
const nameSchema = z.string({ error: "Le nom est requis" }).trim().min(2, "Le nom doit contenir au moins 2 caractères").max(80);
const roleSchema = z.enum(["admin", "staff"]);

const createSchema = z.object({ name: nameSchema, email: emailSchema, password: passwordSchema, role: roleSchema, permissions: permissionsSchema.default([]) });
const updateSchema = z
  .object({ name: nameSchema, role: roleSchema, permissions: permissionsSchema, password: passwordSchema })
  .partial()
  .refine((body) => Object.keys(body).length > 0, "Aucune modification");
const idParams = z.object({ id: z.coerce.number().int().positive() });

const notFound = () => new NotFoundError("Compte introuvable");

/** Membre de l'équipe (admin ou staff) ; un compte client n'est jamais modifiable ici. */
async function findMember(id: number) {
  const member = await prisma.user.findFirst({ where: { id, role: { in: ["admin", "staff"] } }, select: teamFields });
  if (!member) throw notFound();
  return member;
}

/** Garde-fou : il reste toujours au moins un administrateur, et on ne se retire pas ses propres droits. */
async function assertKeepsAdmin(memberId: number, actorId: number) {
  if (memberId === actorId) throw new BadRequestError("Vous ne pouvez pas retirer votre propre accès administrateur.");
  const admins = await prisma.user.count({ where: { role: "admin" } });
  if (admins <= 1) throw new BadRequestError("Il faut garder au moins un administrateur.");
}

const emailTaken = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
const conflict = () => new ConflictError("Un compte existe déjà avec cet e-mail", { email: ["Un compte existe déjà avec cet e-mail"] });

/** /api/admin/team — comptes de l'équipe et leurs droits (administrateur uniquement). */
export const adminTeamRoutes = Router();
adminTeamRoutes.use(requireAdmin);

adminTeamRoutes.get("/", async (_req, res) => {
  const members = await prisma.user.findMany({ where: { role: { in: ["admin", "staff"] } }, orderBy: [{ role: "asc" }, { name: "asc" }], select: teamFields });
  res.json({ members, permissions: PERMISSIONS });
});

adminTeamRoutes.post("/", validate({ body: createSchema }), async (req, res) => {
  const { name, email, password, role, permissions } = req.valid.body as z.infer<typeof createSchema>;
  try {
    const member = await prisma.user.create({
      data: { name, email: email.toLowerCase(), role, permissions: role === "admin" ? [] : permissions, passwordHash: await hashPassword(password) },
      select: teamFields,
    });
    res.status(201).json({ member });
  } catch (err) {
    if (emailTaken(err)) throw conflict();
    throw err;
  }
});

adminTeamRoutes.patch("/:id", validate({ params: idParams }, notFound), validate({ body: updateSchema }), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const body = req.valid.body as z.infer<typeof updateSchema>;
  const member = await findMember(id);
  if (member.role === "admin" && body.role === "staff") await assertKeepsAdmin(id, req.user!.id);
  const role = body.role ?? member.role;
  const data: Prisma.UserUpdateInput = {
    ...(body.name ? { name: body.name } : {}),
    ...(body.role ? { role: body.role } : {}),
    ...(body.permissions || body.role ? { permissions: role === "admin" ? [] : (body.permissions ?? member.permissions) } : {}),
    ...(body.password ? { passwordHash: await hashPassword(body.password) } : {}),
  };
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.user.update({ where: { id }, data, select: teamFields });
    // Nouveau mot de passe : les sessions ouvertes avec l'ancien sont fermées.
    if (body.password) await tx.authSession.deleteMany({ where: { userId: id } });
    return row;
  });
  res.json({ member: updated });
});

adminTeamRoutes.delete("/:id", validate({ params: idParams }, notFound), async (req, res) => {
  const { id } = req.valid.params as { id: number };
  const member = await findMember(id);
  if (id === req.user!.id) throw new BadRequestError("Vous ne pouvez pas supprimer votre propre compte.");
  if (member.role === "admin") await assertKeepsAdmin(id, req.user!.id);
  // Les sessions sont supprimées avec le compte (cascade) : l'accès est coupé immédiatement.
  await prisma.user.delete({ where: { id } });
  res.status(204).end();
});
