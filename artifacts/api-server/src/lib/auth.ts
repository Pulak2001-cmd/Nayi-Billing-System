import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { and, eq, gt } from "drizzle-orm";
import {
  companiesTable,
  db,
  sessionsTable,
  userCompanyAccessTable,
  usersTable,
  type User,
} from "@workspace/db";

export const SESSION_COOKIE_NAME = "naye_haveli_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD_HASH =
  "scrypt$fb82ce284240356fe9dee99461e67f6d$2dd4b02cdb34c83cdce0906bc1c226897dbea33231596dff3555fb5e686eff79b8e0b4df6015efca77491fe10f5a5fb3e6edcb3ef9723ca64fc17fdc0725d1d4";

export type AuthUser = {
  id: number;
  username: string;
  role: "admin" | "user";
  companyKeys: string[];
};

function isProduction() {
  return process.env.NODE_ENV === "production";
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export function verifyPassword(password: string, encoded: string): boolean {
  const [, saltHex, keyHex] = encoded.split("$");
  if (!saltHex || !keyHex) return false;

  try {
    const expected = Buffer.from(keyHex, "hex");
    const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function publicRole(value: string): "admin" | "user" {
  return value === "admin" ? "admin" : "user";
}

export async function getAuthUserFromRecord(user: User): Promise<AuthUser> {
  if (user.role === "admin") {
    const companies = await db
      .select({ key: companiesTable.key })
      .from(companiesTable);
    return {
      id: user.id,
      username: user.username,
      role: "admin",
      companyKeys: companies.map((company) => company.key),
    };
  }

  const access = await db
    .select({ companyKey: userCompanyAccessTable.companyKey })
    .from(userCompanyAccessTable)
    .where(eq(userCompanyAccessTable.userId, user.id));

  return {
    id: user.id,
    username: user.username,
    role: publicRole(user.role),
    companyKeys: access.map((company) => company.companyKey),
  };
}

export async function findUserByUsername(username: string) {
  return db.query.usersTable.findFirst({
    where: eq(usersTable.username, username),
  });
}

export async function getUserById(id: number) {
  return db.query.usersTable.findFirst({
    where: eq(usersTable.id, id),
  });
}

export async function ensureAdminUser(): Promise<void> {
  await db
    .insert(usersTable)
    .values({
      username: DEFAULT_ADMIN_USERNAME,
      passwordHash: DEFAULT_ADMIN_PASSWORD_HASH,
      role: "admin",
    })
    .onConflictDoNothing({ target: usersTable.username });
}

export async function createSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    tokenHash: hashSessionToken(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await db
    .delete(sessionsTable)
    .where(eq(sessionsTable.tokenHash, hashSessionToken(token)));
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    maxAge: SESSION_TTL_MS,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
  });
}

export function getSessionToken(req: Request): string | null {
  const authorization = req.header("authorization");
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length).trim() || null;
  }
  return req.cookies?.[SESSION_COOKIE_NAME] ?? null;
}

export async function getAuthUser(req: Request): Promise<AuthUser | null> {
  const token = getSessionToken(req);
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const session = await db.query.sessionsTable.findFirst({
    where: and(
      eq(sessionsTable.tokenHash, tokenHash),
      gt(sessionsTable.expiresAt, new Date()),
    ),
  });
  if (!session) return null;

  const user = await getUserById(session.userId);
  if (!user) {
    await deleteSession(token);
    return null;
  }
  return getAuthUserFromRecord(user);
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: "Please log in to continue." });
      return;
    }
    res.locals.authUser = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  const user = res.locals.authUser as AuthUser | undefined;
  if (!user) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  if (user.role !== "admin") {
    res.status(403).json({ error: "Administrator access is required." });
    return;
  }
  next();
}

export async function canAccessCompany(
  user: AuthUser,
  companyKey: string,
): Promise<boolean> {
  if (user.role === "admin") return true;
  return user.companyKeys.includes(companyKey);
}