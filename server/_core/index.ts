import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { ensureDefaultBoards } from "../seed";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  await ensureDefaultBoards().catch(error => console.error("[Seed] Could not initialize boards:", error));
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  app.use((req, res, next) => {
    if (req.method === "POST" && req.path.startsWith("/api/trpc")) {
      const origin = req.get("origin");
      const requestHost = (req.get("x-forwarded-host") ?? req.get("host") ?? "").split(",")[0].trim();
      if (origin && requestHost) {
        try {
          if (new URL(origin).host !== requestHost) return res.status(403).json({ error: "Cross-origin request rejected." });
        } catch {
          return res.status(403).json({ error: "Invalid request origin." });
        }
      }
    }
    next();
  });
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  // QuietForum uses its own pseudonymous account and revocable session flow.
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server);
  else serveStatic(app);

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
