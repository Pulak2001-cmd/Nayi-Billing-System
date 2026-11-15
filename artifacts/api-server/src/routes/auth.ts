import { Router, type IRouter } from "express";
import { LoginBody } from "@workspace/api-zod";
import {
  clearSessionCookie,
  createSession,
  findUserByUsername,
  getAuthUser,
  getAuthUserFromRecord,
  getSessionToken,
  setSessionCookie,
  verifyPassword,
  deleteSession,
  requireAuth,
} from "../lib/auth";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a username and password." });
    return;
  }

  const username = parsed.data.username.trim().toLowerCase();
  const user = await findUserByUsername(username);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid username or password." });
    return;
  }

  const token = await createSession(user.id);
  setSessionCookie(res, token);
  res.json(await getAuthUserFromRecord(user));
});

router.get("/auth/me", requireAuth, (_req, res) => {
  res.json(res.locals.authUser);
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const token = getSessionToken(req);
  if (token) await deleteSession(token);
  clearSessionCookie(res);
  res.json({ message: "Logged out." });
});

export default router;