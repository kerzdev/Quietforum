import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import {
  boards, commentVotes, comments, moderationActions, notifications, postVotes, posts,
  reports, savedPosts, sessions, users,
  type User,
} from "../drizzle/schema";
import { getDb } from "./db";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";

const scrypt = promisify(scryptCallback);
const COOKIE = "quietforum_session";
const SESSION_DAYS = 30;
const ipWindows = new Map<string, { start: number; count: number }>();
const userWindows = new Map<string, { start: number; count: number }>();
const postChallenges = new Map<string, { answer: number; expiresAt: number }>();
const passChars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function rateLimit(map: Map<string, { start: number; count: number }>, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = map.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    map.set(key, { start: now, count: 1 });
    if (map.size > 10_000) for (const [k, v] of map) if (now - v.start > windowMs) map.delete(k);
    return;
  }
  if (bucket.count >= limit) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Please slow down and try again shortly." });
  bucket.count++;
}
function ipKey(req: { ip?: string; headers: any }) {
  return String(req.ip ?? req.headers["x-forwarded-for"] ?? "unknown").split(",")[0].slice(0, 80);
}
function userLimit(userId: number, action: string, limit = 20) {
  rateLimit(userWindows, `${userId}:${action}`, limit, 60_000);
}
async function hashSecret(secret: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(secret, salt, 64) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
async function verifySecret(secret: string, encoded: string | null) {
  if (!encoded) return false;
  const [salt, hash] = encoded.split(":");
  if (!salt || !hash || !/^[a-f0-9]{128}$/i.test(hash)) return false;
  const candidate = await scrypt(secret, salt, 64) as Buffer;
  return timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}
function makeRecoveryCode() {
  const bytes = randomBytes(12);
  return Array.from(bytes, b => passChars[b % passChars.length]).join("");
}
function requireDb() {
  return getDb().then(db => {
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The forum database is temporarily unavailable." });
    return db;
  });
}
function publicUser(user: User) {
  return { id: user.id, username: user.username, name: user.username, email: null, role: user.role, createdAt: user.createdAt };
}
function setSession(ctx: { res: any }, token: string) {
  // Public Preview is HTTPS in a cross-site frame; never infer cookie policy from upstream HTTP.
  ctx.res.cookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: "none", path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}
async function createSession(db: any, userId: number) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({ userId, tokenHash, expiresAt });
  return token;
}
function limitUser(ctx: { user: { id: number } }, action: string, max = 20) {
  userLimit(ctx.user.id, action, max);
}

const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user ? publicUser(ctx.user) : null),
  register: publicProcedure.input(z.object({
    username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/, "Use letters, numbers, or underscores."),
    password: z.string().min(10).max(128),
  })).mutation(async ({ ctx, input }) => {
    rateLimit(ipWindows, `register:${ipKey(ctx.req)}`, 5, 60 * 60_000);
    const db = await requireDb();
    const normalized = input.username.toLowerCase();
    const exists = await db.select({ id: users.id }).from(users).where(eq(users.username, normalized)).limit(1);
    if (exists.length) throw new TRPCError({ code: "CONFLICT", message: "That username is already taken." });
    const recoveryCode = makeRecoveryCode();
    const passwordHash = await hashSecret(input.password);
    const recoveryCodeHash = await hashSecret(recoveryCode);
    const [inserted] = await db.insert(users).values({
      openId: `qf_${randomBytes(20).toString("hex")}`,
      username: normalized,
      name: normalized,
      email: null,
      loginMethod: "pseudonymous",
      role: "user",
      passwordHash,
      recoveryCodeHash,
      lastSignedIn: new Date(),
      lastActiveAt: new Date(),
    }).$returningId();
    const userId = Number(inserted.id);
    const token = await createSession(db, userId);
    setSession(ctx, token);
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return { user: publicUser(user), recoveryCode };
  }),
  login: publicProcedure.input(z.object({ username: z.string().trim().min(1).max(32), password: z.string().min(1).max(128) })).mutation(async ({ ctx, input }) => {
    rateLimit(ipWindows, `login:${ipKey(ctx.req)}`, 10, 15 * 60_000);
    const db = await requireDb();
    const [user] = await db.select().from(users).where(eq(users.username, input.username.toLowerCase())).limit(1);
    const valid = await verifySecret(input.password, user?.passwordHash ?? null);
    if (!user || !valid || user.isBanned) throw new TRPCError({ code: "UNAUTHORIZED", message: "Username or password was not recognized." });
    const token = await createSession(db, user.id);
    setSession(ctx, token);
    await db.update(users).set({ lastSignedIn: new Date(), lastActiveAt: new Date() }).where(eq(users.id, user.id));
    return publicUser(user);
  }),
  recover: publicProcedure.input(z.object({ username: z.string().trim().min(1).max(32), recoveryCode: z.string().length(12), newPassword: z.string().min(10).max(128) })).mutation(async ({ ctx, input }) => {
    rateLimit(ipWindows, `recover:${ipKey(ctx.req)}`, 5, 60 * 60_000);
    const db = await requireDb();
    const [user] = await db.select().from(users).where(eq(users.username, input.username.toLowerCase())).limit(1);
    if (!user || user.isBanned || !await verifySecret(input.recoveryCode.toUpperCase(), user.recoveryCodeHash)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Username or recovery code was not recognized." });
    }
    const nextCode = makeRecoveryCode();
    await db.update(users).set({ passwordHash: await hashSecret(input.newPassword), recoveryCodeHash: await hashSecret(nextCode), lastSignedIn: new Date(), lastActiveAt: new Date() }).where(eq(users.id, user.id));
    await db.delete(sessions).where(eq(sessions.userId, user.id));
    const token = await createSession(db, user.id);
    setSession(ctx, token);
    return { user: publicUser(user), recoveryCode: nextCode };
  }),
  logout: publicProcedure.mutation(async ({ ctx }) => {
    if (ctx.sessionToken) {
      const db = await requireDb();
      const hash = createHash("sha256").update(ctx.sessionToken).digest("hex");
      await db.delete(sessions).where(eq(sessions.tokenHash, hash));
    }
    ctx.res.clearCookie(COOKIE, { httpOnly: true, secure: true, sameSite: "none", path: "/" });
    return { success: true };
  }),
});

const boardsRouter = router({
  list: publicProcedure.query(async () => (await requireDb()).select().from(boards).orderBy(asc(boards.name))),
  get: publicProcedure.input(z.object({ slug: z.string().min(1).max(32) })).query(async ({ input }) => {
    const db = await requireDb();
    const [board] = await db.select().from(boards).where(eq(boards.slug, input.slug)).limit(1);
    if (!board) throw new TRPCError({ code: "NOT_FOUND", message: "That board could not be found." });
    return board;
  }),
});

const postFields = {
  id: posts.id, title: posts.title, body: posts.body, url: posts.url,
  createdAt: posts.createdAt, isLocked: posts.isLocked,
  boardSlug: boards.slug, boardName: boards.name,
  author: users.username,
  score: sql<number>`COALESCE((SELECT SUM(pv.value) FROM post_votes pv WHERE pv.postId = ${posts.id}), 0)`,
  commentCount: sql<number>`(SELECT COUNT(*) FROM comments c WHERE c.postId = ${posts.id} AND c.isRemoved = false)`,
};

const postsRouter = router({
  challenge: publicProcedure.query(({ ctx }) => {
    rateLimit(ipWindows, `challenge:${ipKey(ctx.req)}`, 20, 60_000);
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 2 + Math.floor(Math.random() * 8);
    const challengeId = randomBytes(18).toString("hex");
    postChallenges.set(challengeId, { answer: a + b, expiresAt: Date.now() + 3 * 60_000 });
    return { challengeId, prompt: `${a} + ${b} = ?` };
  }),
  feed: publicProcedure.input(z.object({ board: z.string().max(32).optional(), sort: z.enum(["hot", "new", "top"]).default("hot"), page: z.number().int().min(0).max(200).default(0) })).query(async ({ ctx, input }) => {
    const db = await requireDb();
    const filters = [eq(posts.isRemoved, false)];
    if (input.board) filters.push(eq(boards.slug, input.board) as never);
    const order = input.sort === "new" ? desc(posts.createdAt)
      : input.sort === "top" ? desc(sql`score`)
      : desc(sql`(COALESCE((SELECT SUM(pv.value) FROM post_votes pv WHERE pv.postId = ${posts.id}),0) + 1) / POW(TIMESTAMPDIFF(HOUR, ${posts.createdAt}, NOW()) + 2, 1.25)`);
    const rows = await db.select({ ...postFields,
      viewerVote: ctx.user ? sql<number>`COALESCE((SELECT value FROM post_votes v WHERE v.postId = ${posts.id} AND v.userId = ${ctx.user.id}),0)` : sql<number>`0`,
      isSaved: ctx.user ? sql<boolean>`EXISTS(SELECT 1 FROM saved_posts s WHERE s.postId = ${posts.id} AND s.userId = ${ctx.user.id})` : sql<boolean>`false`,
    }).from(posts).innerJoin(boards, eq(posts.boardId, boards.id)).leftJoin(users, eq(posts.userId, users.id))
      .where(and(...filters)).orderBy(order, desc(posts.id)).limit(20).offset(input.page * 20);
    return rows;
  }),
  detail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const db = await requireDb();
    const [post] = await db.select({ ...postFields,
      viewerVote: ctx.user ? sql<number>`COALESCE((SELECT value FROM post_votes v WHERE v.postId = ${posts.id} AND v.userId = ${ctx.user.id}),0)` : sql<number>`0`,
      isSaved: ctx.user ? sql<boolean>`EXISTS(SELECT 1 FROM saved_posts s WHERE s.postId = ${posts.id} AND s.userId = ${ctx.user.id})` : sql<boolean>`false`,
    }).from(posts).innerJoin(boards, eq(posts.boardId, boards.id)).leftJoin(users, eq(posts.userId, users.id)).where(and(eq(posts.id, input.id), eq(posts.isRemoved, false))).limit(1);
    if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "This discussion is no longer available." });
    return post;
  }),
  create: protectedProcedure.input(z.object({ boardId: z.number().int().positive(), title: z.string().trim().min(6).max(200), body: z.string().trim().min(1).max(10_000), url: z.string().url().max(2048).refine(value => /^https?:\/\//i.test(value), "Use an http or https link.").optional().or(z.literal("")), challengeId: z.string().length(36), challengeAnswer: z.number().int() })).mutation(async ({ ctx, input }) => {
    limitUser(ctx, "post", 5);
    const challenge = postChallenges.get(input.challengeId);
    postChallenges.delete(input.challengeId);
    if (!challenge || challenge.expiresAt < Date.now() || challenge.answer !== input.challengeAnswer) throw new TRPCError({ code: "BAD_REQUEST", message: "Please complete the quick check and try again." });
    const db = await requireDb();
    const [board] = await db.select({ id: boards.id }).from(boards).where(eq(boards.id, input.boardId)).limit(1);
    if (!board) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an existing board." });
    const [result] = await db.insert(posts).values({ boardId: input.boardId, userId: ctx.user.id, title: input.title, body: input.body, url: input.url || null });
    return { id: Number(result.insertId) };
  }),
  vote: protectedProcedure.input(z.object({ id: z.number().int().positive(), value: z.union([z.literal(-1), z.literal(0), z.literal(1)]) })).mutation(async ({ ctx, input }) => {
    limitUser(ctx, "vote", 90);
    const db = await requireDb();
    const [target] = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.id, input.id), eq(posts.isRemoved, false))).limit(1);
    if (!target) throw new TRPCError({ code: "NOT_FOUND" });
    const [existing] = await db.select().from(postVotes).where(and(eq(postVotes.userId, ctx.user.id), eq(postVotes.postId, input.id))).limit(1);
    if (!input.value) { if (existing) await db.delete(postVotes).where(and(eq(postVotes.userId, ctx.user.id), eq(postVotes.postId, input.id))); }
    else if (existing) await db.update(postVotes).set({ value: input.value, createdAt: new Date() }).where(and(eq(postVotes.userId, ctx.user.id), eq(postVotes.postId, input.id)));
    else await db.insert(postVotes).values({ userId: ctx.user.id, postId: input.id, value: input.value });
    return { value: input.value };
  }),
  save: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const [saved] = await db.select().from(savedPosts).where(and(eq(savedPosts.userId, ctx.user.id), eq(savedPosts.postId, input.id))).limit(1);
    if (saved) await db.delete(savedPosts).where(and(eq(savedPosts.userId, ctx.user.id), eq(savedPosts.postId, input.id)));
    else await db.insert(savedPosts).values({ userId: ctx.user.id, postId: input.id });
    return { saved: !saved };
  }),
});

const commentsRouter = router({
  list: publicProcedure.input(z.object({ postId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const db = await requireDb();
    const rows = await db.select({ id: comments.id, postId: comments.postId, parentCommentId: comments.parentCommentId,
      userId: comments.userId, author: users.username, body: comments.body, isRemoved: comments.isRemoved,
      createdAt: comments.createdAt,
      score: sql<number>`COALESCE((SELECT SUM(cv.value) FROM comment_votes cv WHERE cv.commentId = ${comments.id}), 0)`,
      viewerVote: ctx.user ? sql<number>`COALESCE((SELECT value FROM comment_votes v WHERE v.commentId = ${comments.id} AND v.userId = ${ctx.user.id}),0)` : sql<number>`0`,
    }).from(comments).leftJoin(users, eq(comments.userId, users.id)).where(eq(comments.postId, input.postId)).orderBy(asc(comments.createdAt)).limit(500);
    return rows;
  }),
  add: protectedProcedure.input(z.object({ postId: z.number().int().positive(), parentCommentId: z.number().int().positive().nullable(), body: z.string().trim().min(1).max(4000) })).mutation(async ({ ctx, input }) => {
    limitUser(ctx, "comment", 15);
    const db = await requireDb();
    const [post] = await db.select().from(posts).where(and(eq(posts.id, input.postId), eq(posts.isRemoved, false))).limit(1);
    if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "This discussion could not be found." });
    if (post.isLocked) throw new TRPCError({ code: "FORBIDDEN", message: "This discussion is locked." });
    let recipient: number | null = post.userId;
    if (input.parentCommentId !== null) {
      const [parent] = await db.select().from(comments).where(and(eq(comments.id, input.parentCommentId), eq(comments.postId, input.postId), eq(comments.isRemoved, false))).limit(1);
      if (!parent) throw new TRPCError({ code: "BAD_REQUEST", message: "That parent reply is no longer available." });
      recipient = parent.userId ?? post.userId;
    }
    const [result] = await db.insert(comments).values({ postId: input.postId, parentCommentId: input.parentCommentId, userId: ctx.user.id, body: input.body });
    const commentId = Number(result.insertId);
    if (recipient && recipient !== ctx.user.id) {
      await db.insert(notifications).values({ recipientUserId: recipient, commentId, postId: input.postId }).onDuplicateKeyUpdate({ set: { isRead: false } });
    }
    return { id: commentId };
  }),
  vote: protectedProcedure.input(z.object({ id: z.number().int().positive(), value: z.union([z.literal(-1), z.literal(0), z.literal(1)]) })).mutation(async ({ ctx, input }) => {
    limitUser(ctx, "comment-vote", 90);
    const db = await requireDb();
    const [target] = await db.select({ id: comments.id }).from(comments).where(and(eq(comments.id, input.id), eq(comments.isRemoved, false))).limit(1);
    if (!target) throw new TRPCError({ code: "NOT_FOUND" });
    const [existing] = await db.select().from(commentVotes).where(and(eq(commentVotes.userId, ctx.user.id), eq(commentVotes.commentId, input.id))).limit(1);
    const where = and(eq(commentVotes.userId, ctx.user.id), eq(commentVotes.commentId, input.id));
    if (!input.value) { if (existing) await db.delete(commentVotes).where(where); }
    else if (existing) await db.update(commentVotes).set({ value: input.value, createdAt: new Date() }).where(where);
    else await db.insert(commentVotes).values({ userId: ctx.user.id, commentId: input.id, value: input.value });
    return { value: input.value };
  }),
});

const meRouter = router({
  posts: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    return db.select({ ...postFields, viewerVote: sql<number>`0`, isSaved: sql<boolean>`false` })
      .from(posts).innerJoin(boards, eq(posts.boardId, boards.id)).leftJoin(users, eq(posts.userId, users.id))
      .where(and(eq(posts.userId, ctx.user.id), eq(posts.isRemoved, false))).orderBy(desc(posts.createdAt)).limit(100);
  }),
  saved: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    return db.select({ ...postFields, viewerVote: sql<number>`0`, isSaved: sql<boolean>`true` })
      .from(savedPosts).innerJoin(posts, eq(savedPosts.postId, posts.id)).innerJoin(boards, eq(posts.boardId, boards.id)).leftJoin(users, eq(posts.userId, users.id))
      .where(and(eq(savedPosts.userId, ctx.user.id), eq(posts.isRemoved, false))).orderBy(desc(savedPosts.createdAt)).limit(100);
  }),
  inbox: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    const rows = await db.select({ id: notifications.id, isRead: notifications.isRead, createdAt: notifications.createdAt,
      postId: posts.id, postTitle: posts.title, boardSlug: boards.slug,
      commentBody: comments.body, commentRemoved: comments.isRemoved, author: users.username,
    }).from(notifications).innerJoin(comments, eq(notifications.commentId, comments.id))
      .innerJoin(posts, eq(notifications.postId, posts.id)).innerJoin(boards, eq(posts.boardId, boards.id))
      .leftJoin(users, eq(comments.userId, users.id)).where(eq(notifications.recipientUserId, ctx.user.id))
      .orderBy(desc(notifications.createdAt)).limit(100);
    const [unread] = await db.select({ value: count() }).from(notifications).where(and(eq(notifications.recipientUserId, ctx.user.id), eq(notifications.isRead, false)));
    return { items: rows, unread: Number(unread?.value ?? 0) };
  }),
  markRead: protectedProcedure.input(z.object({ id: z.number().int().positive().optional(), all: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (input.all) await db.update(notifications).set({ isRead: true }).where(and(eq(notifications.recipientUserId, ctx.user.id), eq(notifications.isRead, false)));
    else if (input.id) await db.update(notifications).set({ isRead: true }).where(and(eq(notifications.id, input.id), eq(notifications.recipientUserId, ctx.user.id)));
    return { success: true };
  }),
  report: protectedProcedure.input(z.object({ targetType: z.enum(["post", "comment"]), targetId: z.number().int().positive(), reason: z.string().trim().min(8).max(500) })).mutation(async ({ ctx, input }) => {
    limitUser(ctx, "report", 8);
    const db = await requireDb();
    const table = input.targetType === "post" ? posts : comments;
    const [target] = await db.select({ id: table.id }).from(table).where(and(eq(table.id, input.targetId), eq(table.isRemoved, false))).limit(1);
    if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "That content is no longer available." });
    await db.insert(reports).values({ reporterUserId: ctx.user.id, targetType: input.targetType, targetId: input.targetId, targetKey: `${input.targetType}:${input.targetId}`, reason: input.reason }).onDuplicateKeyUpdate({ set: { reason: input.reason, status: "open" } });
    return { success: true };
  }),
});

const adminRouter = router({
  stats: adminProcedure.query(async () => {
    const db = await requireDb();
    const now = Date.now();
    const day7 = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const fiveMin = new Date(now - 5 * 60 * 1000);
    const [accounts] = await db.select({ value: count() }).from(users).where(isNotNull(users.username));
    const [week] = await db.select({ value: count() }).from(users).where(and(gte(users.lastActiveAt, day7), isNotNull(users.username)));
    const [recent] = await db.select({ value: count() }).from(users).where(and(gte(users.lastActiveAt, fiveMin), isNotNull(users.username)));
    const [postCount] = await db.select({ value: count() }).from(posts);
    const [commentCount] = await db.select({ value: count() }).from(comments);
    const [openReports] = await db.select({ value: count() }).from(reports).where(eq(reports.status, "open"));
    return { accounts: Number(accounts?.value ?? 0), active7d: Number(week?.value ?? 0), active5m: Number(recent?.value ?? 0), posts: Number(postCount?.value ?? 0), comments: Number(commentCount?.value ?? 0), openReports: Number(openReports?.value ?? 0) };
  }),
  reports: adminProcedure.input(z.object({ status: z.enum(["open", "reviewed", "dismissed"]).default("open") })).query(async ({ input }) => {
    const db = await requireDb();
    const rows = await db.select({ id: reports.id, targetType: reports.targetType, targetId: reports.targetId, reason: reports.reason, status: reports.status, createdAt: reports.createdAt, reporter: users.username })
      .from(reports).innerJoin(users, eq(reports.reporterUserId, users.id)).where(eq(reports.status, input.status)).orderBy(desc(reports.createdAt)).limit(100);
    return Promise.all(rows.map(async report => {
      if (report.targetType === "post") {
        const [target] = await db.select({ title: posts.title, body: posts.body, boardSlug: boards.slug }).from(posts).innerJoin(boards, eq(posts.boardId, boards.id)).where(eq(posts.id, report.targetId)).limit(1);
        return { ...report, target: target ? { ...target, body: target.body.slice(0, 400) } : null };
      }
      const [target] = await db.select({ body: comments.body, postId: comments.postId }).from(comments).where(eq(comments.id, report.targetId)).limit(1);
      return { ...report, target: target ? { title: `Reply on discussion #${target.postId}`, body: target.body.slice(0, 400), boardSlug: "" } : null };
    }));
  }),
  moderate: adminProcedure.input(z.object({ reportId: z.number().int().positive(), action: z.enum(["remove", "lock", "ban", "dismiss"]), reason: z.string().trim().min(4).max(500) })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const [report] = await db.select().from(reports).where(eq(reports.id, input.reportId)).limit(1);
    if (!report) throw new TRPCError({ code: "NOT_FOUND", message: "Report not found." });
    const record = async (targetType: string, targetId: number | string) => db.insert(moderationActions).values({ moderatorUserId: ctx.user.id, targetType, targetId: String(targetId), action: input.action, reason: input.reason });
    if (input.action === "dismiss") {
      await db.update(reports).set({ status: "dismissed" }).where(eq(reports.id, report.id));
      await record("report", report.id);
      return { success: true };
    }
    if (input.action === "remove") {
      if (report.targetType === "post") await db.update(posts).set({ isRemoved: true }).where(eq(posts.id, report.targetId));
      else await db.update(comments).set({ isRemoved: true, body: "" }).where(eq(comments.id, report.targetId));
      await db.update(reports).set({ status: "reviewed" }).where(and(eq(reports.targetType, report.targetType), eq(reports.targetId, report.targetId)));
    }
    if (input.action === "lock" && report.targetType === "post") {
      await db.update(posts).set({ isLocked: true }).where(eq(posts.id, report.targetId));
      await db.update(reports).set({ status: "reviewed" }).where(eq(reports.id, report.id));
    }
    if (input.action === "ban") {
      const item = report.targetType === "post" ? posts : comments;
      const [owner] = await db.select({ userId: item.userId }).from(item).where(eq(item.id, report.targetId)).limit(1);
      if (owner?.userId) {
        await db.update(users).set({ isBanned: true }).where(eq(users.id, owner.userId));
        await db.delete(sessions).where(eq(sessions.userId, owner.userId));
        await record("user", owner.userId);
      }
      await db.update(reports).set({ status: "reviewed" }).where(eq(reports.id, report.id));
    }
    if (input.action !== "ban") await record(report.targetType, report.targetId);
    return { success: true };
  }),
  directAction: adminProcedure.input(z.object({ targetType: z.enum(["post", "comment"]), targetId: z.number().int().positive(), action: z.enum(["remove", "lock"]), reason: z.string().trim().min(4).max(500) })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (input.action === "remove") {
      if (input.targetType === "post") await db.update(posts).set({ isRemoved: true }).where(eq(posts.id, input.targetId));
      else await db.update(comments).set({ isRemoved: true, body: "" }).where(eq(comments.id, input.targetId));
    } else {
      if (input.targetType !== "post") throw new TRPCError({ code: "BAD_REQUEST", message: "Only discussions can be locked." });
      await db.update(posts).set({ isLocked: true }).where(eq(posts.id, input.targetId));
    }
    await db.insert(moderationActions).values({ moderatorUserId: ctx.user.id, targetType: input.targetType, targetId: String(input.targetId), action: input.action, reason: input.reason });
    return { success: true };
  }),
});

export const appRouter = router({
  auth: authRouter,
  boards: boardsRouter,
  posts: postsRouter,
  comments: commentsRouter,
  me: meRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
