import { eq } from "drizzle-orm";
import { boards } from "../drizzle/schema";
import { getDb } from "./db";

const defaults = [
  { slug: "open-floor", name: "Open Floor", description: "Thoughts and questions that don’t fit anywhere else." },
  { slug: "confessions", name: "Confessions", description: "A little honesty, shared without a name attached." },
  { slug: "technology", name: "Technology", description: "Tools, ideas, and the futures we’re building." },
  { slug: "everyday-life", name: "Everyday Life", description: "The ordinary things that turn out not to be ordinary." },
  { slug: "making", name: "Making & Craft", description: "Show your process, trade notes, and learn together." },
  { slug: "ask-away", name: "Ask Away", description: "Curious questions deserve thoughtful answers." },
];

export async function ensureDefaultBoards() {
  const db = await getDb();
  if (!db) return;
  for (const board of defaults) {
    const [found] = await db.select({ id: boards.id }).from(boards).where(eq(boards.slug, board.slug)).limit(1);
    if (!found) await db.insert(boards).values(board);
  }
}
