import {
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";

// The username and credential fields are nullable solely to preserve compatibility
// with the starter's existing OAuth schema during upgrades; QuietForum signup requires them.
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  username: varchar("username", { length: 32 }),
  passwordHash: text("passwordHash"),
  recoveryCodeHash: text("recoveryCodeHash"),
  isBanned: boolean("isBanned").default(false).notNull(),
  lastActiveAt: timestamp("lastActiveAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}, table => [uniqueIndex("users_username_unique").on(table.username)]);

export const sessions = mysqlTable("sessions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("sessions_user_expiry_idx").on(table.userId, table.expiresAt)]);

export const boards = mysqlTable("boards", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 64 }).notNull(),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const posts = mysqlTable("posts", {
  id: int("id").autoincrement().primaryKey(),
  boardId: int("boardId").notNull().references(() => boards.id, { onDelete: "cascade" }),
  userId: int("userId").references(() => users.id, { onDelete: "set null" }),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body").notNull(),
  url: varchar("url", { length: 2048 }),
  isLocked: boolean("isLocked").default(false).notNull(),
  isRemoved: boolean("isRemoved").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [index("posts_board_created_idx").on(table.boardId, table.createdAt), index("posts_user_created_idx").on(table.userId, table.createdAt)]);

export const comments = mysqlTable("comments", {
  id: int("id").autoincrement().primaryKey(),
  postId: int("postId").notNull().references(() => posts.id, { onDelete: "cascade" }),
  parentCommentId: int("parentCommentId").references((): AnyMySqlColumn => comments.id, { onDelete: "cascade" }),
  userId: int("userId").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  isRemoved: boolean("isRemoved").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("comments_post_created_idx").on(table.postId, table.createdAt), index("comments_parent_created_idx").on(table.parentCommentId, table.createdAt)]);

export const postVotes = mysqlTable("post_votes", {
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  postId: int("postId").notNull().references(() => posts.id, { onDelete: "cascade" }),
  value: int("value").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [primaryKey({ columns: [table.userId, table.postId] }), index("post_votes_post_idx").on(table.postId)]);

export const commentVotes = mysqlTable("comment_votes", {
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  commentId: int("commentId").notNull().references(() => comments.id, { onDelete: "cascade" }),
  value: int("value").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [primaryKey({ columns: [table.userId, table.commentId] }), index("comment_votes_comment_idx").on(table.commentId)]);

export const savedPosts = mysqlTable("saved_posts", {
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  postId: int("postId").notNull().references(() => posts.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [primaryKey({ columns: [table.userId, table.postId] }), index("saved_posts_user_created_idx").on(table.userId, table.createdAt)]);

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  recipientUserId: int("recipientUserId").notNull().references(() => users.id, { onDelete: "cascade" }),
  commentId: int("commentId").notNull().references(() => comments.id, { onDelete: "cascade" }),
  postId: int("postId").notNull().references(() => posts.id, { onDelete: "cascade" }),
  isRead: boolean("isRead").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [uniqueIndex("notification_recipient_comment_unique").on(table.recipientUserId, table.commentId), index("notifications_inbox_idx").on(table.recipientUserId, table.isRead, table.createdAt)]);

export const reports = mysqlTable("reports", {
  id: int("id").autoincrement().primaryKey(),
  reporterUserId: int("reporterUserId").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetType: mysqlEnum("targetType", ["post", "comment"]).notNull(),
  targetId: int("targetId").notNull(),
  targetKey: varchar("targetKey", { length: 32 }).notNull(),
  reason: varchar("reason", { length: 500 }).notNull(),
  status: mysqlEnum("status", ["open", "reviewed", "dismissed"]).default("open").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [uniqueIndex("reporter_target_unique").on(table.reporterUserId, table.targetKey), index("reports_status_created_idx").on(table.status, table.createdAt)]);

export const moderationActions = mysqlTable("moderation_actions", {
  id: int("id").autoincrement().primaryKey(),
  moderatorUserId: int("moderatorUserId").notNull().references(() => users.id, { onDelete: "restrict" }),
  targetType: varchar("targetType", { length: 24 }).notNull(),
  targetId: varchar("targetId", { length: 64 }).notNull(),
  action: varchar("action", { length: 32 }).notNull(),
  reason: varchar("reason", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("moderation_actions_target_idx").on(table.targetType, table.targetId)]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
