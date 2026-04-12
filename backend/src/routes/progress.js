import { Hono } from "hono";
import { queries } from "../db.js";
import { authMiddleware } from "../middleware.js";

const progress = new Hono();

progress.use("/*", authMiddleware());

/** Get current user's full quest progress */
progress.get("/", (c) => {
  const user = c.get("user");
  const rows = queries.getProgress.all(parseInt(user.sub));
  return c.json(rows);
});

/** Bulk-sync quest progress (array of { questIndex, completed }) */
progress.post("/sync", (c) => {
  const user = c.get("user");
  return c.req.json().then((items) => {
    if (!Array.isArray(items)) return c.json({ error: "Expected array" }, 400);

    for (const item of items) {
      const { questIndex, completed } = item;
      if (typeof questIndex !== "number") continue;
      queries.upsertProgress.run(
        parseInt(user.sub),
        questIndex,
        completed ? 1 : 0,
        completed ? Math.floor(Date.now() / 1000) : null
      );
    }
    return c.json({ ok: true, synced: items.length });
  });
});

/** Mark a single quest completed */
progress.put("/:questIndex", (c) => {
  const user = c.get("user");
  const questIndex = parseInt(c.req.param("questIndex"));

  if (isNaN(questIndex)) return c.json({ error: "Invalid quest index" }, 400);

  queries.upsertProgress.run(
    parseInt(user.sub),
    questIndex,
    1,
    Math.floor(Date.now() / 1000)
  );
  return c.json({ ok: true });
});

export default progress;
