import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./env";
import { api } from "./routes/api";
export { LiveHub } from "./durable-objects/LiveHub";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", cors({ origin: "*", credentials: true }));

app.route("/api", api);

app.get("*", async (c) => {
  return c.env.ASETS.fetch(c.req.raw);
});

export default app;