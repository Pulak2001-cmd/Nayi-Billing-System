import { Router, type IRouter } from "express";
import { asc, eq, inArray } from "drizzle-orm";
import {
  ChangeUserPasswordBody,
  CreateUserBody,
  UpdateUserCompanyAccessBody,
} from "@workspace/api-zod";
import {
  companiesTable,
  db,
  userCompanyAccessTable,
  usersTable,
} from "@workspace/db";
import { ensureDefaultCompanies, normalizeCompany } from "../lib/company-data";
import { hashPassword, requireAdmin } from "../lib/auth";

const router: IRouter = Router();

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "cause" in error &&
      (error.cause as { code?: string } | null)?.code === "23505",
  );
}

async function getAdminUsers() {
  await ensureDefaultCompanies();
  const users = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      role: usersTable.role,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable)
    .orderBy(asc(usersTable.username));
  const accessRows =
    users.length === 0
      ? []
      : await db
          .select({
            userId: userCompanyAccessTable.userId,
            companyKey: userCompanyAccessTable.companyKey,
          })
          .from(userCompanyAccessTable)
          .where(
            inArray(
              userCompanyAccessTable.userId,
              users.map((user) => user.id),
            ),
          );
  const companies = await db
    .select()
    .from(companiesTable)
    .orderBy(asc(companiesTable.name));
  const companyByKey = new Map(
    companies.map((company) => [company.key, normalizeCompany(company)]),
  );
  const accessByUser = new Map<number, string[]>();
  for (const row of accessRows) {
    const keys = accessByUser.get(row.userId) ?? [];
    keys.push(row.companyKey);
    accessByUser.set(row.userId, keys);
  }

  return users.map((user) => {
    const companyKeys =
      user.role === "admin"
        ? companies.map((company) => company.key)
        : accessByUser.get(user.id) ?? [];
    return {
      id: user.id,
      username: user.username,
      role: user.role === "admin" ? "admin" : "user",
      companyKeys,
      companies: companyKeys
        .map((key) => companyByKey.get(key))
        .filter((company): company is NonNullable<typeof company> => Boolean(company)),
      createdAt:
        user.createdAt instanceof Date
          ? user.createdAt.toISOString()
          : user.createdAt,
    };
  });
}

router.use("/admin", requireAdmin);

router.get("/admin/users", async (_req, res) => {
  res.json(await getAdminUsers());
});

router.post("/admin/users", async (req, res): Promise<void> => {
  const parsed = CreateUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Use a username of 3–80 letters, numbers, dots, dashes, or underscores and a password of at least 8 characters.",
    });
    return;
  }

  const username = parsed.data.username.trim().toLowerCase();
  const companyKeys = [...new Set(parsed.data.companyKeys.map((key) => key.trim()))];
  const companies = await db
    .select({ key: companiesTable.key })
    .from(companiesTable)
    .where(inArray(companiesTable.key, companyKeys));
  if (companies.length !== companyKeys.length) {
    res.status(400).json({ error: "One or more selected companies are invalid." });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(usersTable)
        .values({
          username,
          passwordHash: hashPassword(parsed.data.password),
          role: "user",
        })
        .returning({
          id: usersTable.id,
          username: usersTable.username,
          role: usersTable.role,
          createdAt: usersTable.createdAt,
        });

      if (!user) throw new Error("User creation did not return a user.");
      if (companyKeys.length > 0) {
        await tx.insert(userCompanyAccessTable).values(
          companyKeys.map((companyKey) => ({
            userId: user.id,
            companyKey,
          })),
        );
      }
      return user;
    });

    const createdUser = (await getAdminUsers()).find(
      (user) => user.id === created.id,
    );
    if (!createdUser) {
      res.status(500).json({ error: "The user was created but could not be loaded." });
      return;
    }
    res.status(201).json(createdUser);
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "That username is already in use." });
      return;
    }
    throw error;
  }
});

router.patch("/admin/users/:userId/password", async (req, res): Promise<void> => {
  const userId = Number(req.params.userId);
  const parsed = ChangeUserPasswordBody.safeParse(req.body);
  if (!Number.isInteger(userId) || userId <= 0 || !parsed.success) {
    res.status(400).json({
      error: "Enter a valid user ID and a password of at least 8 characters.",
    });
    return;
  }

  const [updatedUser] = await db
    .update(usersTable)
    .set({ passwordHash: hashPassword(parsed.data.password) })
    .where(eq(usersTable.id, userId))
    .returning({ id: usersTable.id });
  if (!updatedUser) {
    res.status(404).json({ error: "That user could not be found." });
    return;
  }

  res.json({ message: "Password changed successfully." });
});

router.patch("/admin/users/:userId/companies", async (req, res): Promise<void> => {
  const userId = Number(req.params.userId);
  const parsed = UpdateUserCompanyAccessBody.safeParse(req.body);
  if (!Number.isInteger(userId) || userId <= 0 || !parsed.success) {
    res.status(400).json({ error: "Choose a valid set of company access permissions." });
    return;
  }

  const [targetUser] = await db
    .select({ id: usersTable.id, role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, userId));
  if (!targetUser) {
    res.status(404).json({ error: "That user could not be found." });
    return;
  }
  if (targetUser.role === "admin") {
    res.status(400).json({ error: "Administrators already have access to every company." });
    return;
  }

  const companyKeys = [...new Set(parsed.data.companyKeys.map((key) => key.trim()))];
  const companies = await db
    .select({ key: companiesTable.key })
    .from(companiesTable)
    .where(inArray(companiesTable.key, companyKeys));
  if (companies.length !== companyKeys.length) {
    res.status(400).json({ error: "One or more selected companies are invalid." });
    return;
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(userCompanyAccessTable)
      .where(eq(userCompanyAccessTable.userId, userId));
    if (companyKeys.length > 0) {
      await tx.insert(userCompanyAccessTable).values(
        companyKeys.map((companyKey) => ({
          userId,
          companyKey,
        })),
      );
    }
  });

  const updatedUser = (await getAdminUsers()).find((user) => user.id === userId);
  if (!updatedUser) {
    res.status(500).json({ error: "The user's access was updated but could not be loaded." });
    return;
  }
  res.json(updatedUser);
});

export default router;