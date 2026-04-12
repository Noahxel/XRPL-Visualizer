import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { queries } from "./db.js";
import { authMiddleware } from "./middleware.js";
import auth from "./routes/auth.js";
import classrooms from "./routes/classrooms.js";
import progress from "./routes/progress.js";

const app = new Hono();

// ── Global middleware ────────────────────────────────────────────────────────

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: (origin) => origin || "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

// ── Routes ───────────────────────────────────────────────────────────────────

app.get("/", (c) => c.json({ ok: true, service: "XRPL Visualizer API", version: "1.0.0" }));

app.route("/api/auth",       auth);
app.route("/api/classrooms", classrooms);
app.route("/api/progress",   progress);

/** Get current authenticated user profile + progress summary */
app.get("/api/me", authMiddleware(), (c) => {
  const user = c.get("user");
  const profile = queries.getUserById.get(parseInt(user.sub));
  const progressRows = queries.getProgress.all(parseInt(user.sub));
  const completed = progressRows.filter((r) => r.completed).length;
  return c.json({ ...profile, completed_quests: completed, progress: progressRows });
});

// ── Start ────────────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || "3001");
console.log(`🚀 XRPL Visualizer API running on http://localhost:${PORT}`);

export default {
  port: PORT,
  fetch: app.fetch,
};
