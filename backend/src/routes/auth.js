import { Hono } from "hono";
import bcrypt from "bcryptjs";
import { queries } from "../db.js";
import { signToken } from "../middleware.js";

const auth = new Hono();

auth.post("/register", async (c) => {
  const { username, password } = await c.req.json();

  if (!username?.trim() || !password?.trim()) {
    return c.json({ error: "Username and password are required" }, 400);
  }
  if (username.length < 3 || username.length > 32) {
    return c.json({ error: "Username must be 3–32 characters" }, 400);
  }
  if (password.length < 6) {
    return c.json({ error: "Password must be at least 6 characters" }, 400);
  }

  const existing = queries.getUserByUsername.get(username.trim());
  if (existing) {
    return c.json({ error: "Username already taken" }, 409);
  }

  const hash = await bcrypt.hash(password, 10);
  const user = queries.createUser.get(username.trim(), hash);
  const token = await signToken({ sub: String(user.id), username: user.username });

  return c.json({ token, user: { id: user.id, username: user.username } }, 201);
});

auth.post("/login", async (c) => {
  const { username, password } = await c.req.json();

  if (!username?.trim() || !password?.trim()) {
    return c.json({ error: "Username and password are required" }, 400);
  }

  const user = queries.getUserByUsername.get(username.trim());
  if (!user) {
    return c.json({ error: "Invalid credentials" }, 401);
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return c.json({ error: "Invalid credentials" }, 401);
  }

  const token = await signToken({ sub: String(user.id), username: user.username });
  return c.json({ token, user: { id: user.id, username: user.username } });
});

export default auth;
