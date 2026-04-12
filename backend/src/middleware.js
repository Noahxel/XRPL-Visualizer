import { jwtVerify, SignJWT } from "jose";

const SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "xrpl-visualizer-secret-change-in-prod"
);

export async function signToken(payload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET);
}

export async function verifyToken(token) {
  const { payload } = await jwtVerify(token, SECRET);
  return payload;
}

/** Hono middleware — attaches ctx.var.user or returns 401 */
export function authMiddleware() {
  return async (c, next) => {
    const header = c.req.header("Authorization");
    if (!header?.startsWith("Bearer ")) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    try {
      const payload = await verifyToken(header.slice(7));
      c.set("user", payload);
      return next();
    } catch {
      return c.json({ error: "Invalid token" }, 401);
    }
  };
}
