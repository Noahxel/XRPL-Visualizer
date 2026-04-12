import { Hono } from "hono";
import { queries } from "../db.js";
import { authMiddleware } from "../middleware.js";

const classrooms = new Hono();

/** Generate a short random join code */
function genCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

// ── Public routes ────────────────────────────────────────────────────────────

/** List all classrooms with member count */
classrooms.get("/", (c) => {
  const rows = queries.listClassrooms.all();
  return c.json(rows);
});

/** Get one classroom + scoreboard */
classrooms.get("/:id", (c) => {
  const id = parseInt(c.req.param("id"));
  const classroom = queries.getClassroomById.get(id);
  if (!classroom) return c.json({ error: "Not found" }, 404);

  const scoreboard = queries.getClassroomMembers.all(id);
  return c.json({ ...classroom, scoreboard });
});

// ── Protected routes ─────────────────────────────────────────────────────────

classrooms.use("/*", authMiddleware());

/** Create a classroom */
classrooms.post("/", (c) => {
  const user = c.get("user");
  const body = c.req.json();

  return body.then(({ name }) => {
    if (!name?.trim()) return c.json({ error: "Classroom name is required" }, 400);
    if (name.length > 64) return c.json({ error: "Name too long (max 64 chars)" }, 400);

    let code, attempts = 0;
    do {
      code = genCode();
      attempts++;
    } while (queries.getClassroomByCode.get(code) && attempts < 10);

    const classroom = queries.createClassroom.get(name.trim(), code, parseInt(user.sub));

    // Creator auto-joins
    queries.joinClassroom.run(classroom.id, parseInt(user.sub));

    return c.json(classroom, 201);
  });
});

/** Join a classroom by code */
classrooms.post("/join", (c) => {
  const user = c.get("user");
  return c.req.json().then(({ code }) => {
    if (!code?.trim()) return c.json({ error: "Join code is required" }, 400);

    const classroom = queries.getClassroomByCode.get(code.trim().toUpperCase());
    if (!classroom) return c.json({ error: "Classroom not found" }, 404);

    queries.joinClassroom.run(classroom.id, parseInt(user.sub));
    return c.json({ message: "Joined!", classroom });
  });
});

export default classrooms;
