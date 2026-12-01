import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { parse } from "cookie";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { createHash } from "node:crypto";
import { sessions, users, type User } from "../../drizzle/schema";
import { getDb } from "../db";

const SESSION_COOKIE = "quietforum_session";
const SESSION_IDLE_UPDATE_MS = 60_000;

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  sessionToken: string | null;
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: User | null = null;
  let sessionToken: string | null = null;
  try {
    const cookies = parse(opts.req.headers.cookie ?? "");
    const bearer = opts.req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    sessionToken = bearer ?? cookies[SESSION_COOKIE] ?? null;
    if (sessionToken && sessionToken.length <= 256) {
      const db = await getDb();
      if (db) {
        const tokenHash = createHash("sha256").update(sessionToken).digest("hex");
        const rows = await db.select({ user: users, expiresAt: sessions.expiresAt })
          .from(sessions).innerJoin(users, eq(sessions.userId, users.id))
          .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
          .limit(1);
        const found = rows[0];
        if (found && !found.user.isBanned) {
          user = found.user;
          const cutoff = new Date(Date.now() - SESSION_IDLE_UPDATE_MS);
          if (!user.lastActiveAt || user.lastActiveAt < cutoff) {
            await db.update(users).set({ lastActiveAt: new Date() }).where(and(
              eq(users.id, user.id),
              or(isNull(users.lastActiveAt), lt(users.lastActiveAt, cutoff)),
            ));
          }
        }
      }
    }
  } catch (error) {
    // Public pages remain available if an optional session lookup fails.
    console.warn("[Auth] Session lookup unavailable:", error instanceof Error ? error.message : error);
    user = null;
    sessionToken = null;
  }
  return { req: opts.req, res: opts.res, user, sessionToken };
}
