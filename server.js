// SevaConnect — Express server entry point.
// Serves the static frontend (public/) and the JSON-file-backed REST API (/api).
// Gateway-aware: when a request arrives with ?XTransformPort=<port> (Caddy gateway),
// rewrites asset <link>/<script> URLs in index.html to carry that query and injects
// window.__GATEWAY_PORT__ so the frontend's API calls route through the gateway too.
import express from "express";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

import { volunteersRouter } from "./src/routes/volunteers.js";
import { tasksRouter } from "./src/routes/tasks.js";
import { assignmentsRouter } from "./src/routes/assignments.js";
import { participationRouter } from "./src/routes/participation.js";
import { statsRouter } from "./src/routes/stats.js";
import { publicRouter } from "./src/routes/public.js";
import { adminCredentialsConfigured, authRouter, requireAdmin } from "./src/auth.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const PUBLIC_DIR = join(__dirname, "public");

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

// Tiny request logger
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// ---- API ----
app.use("/api/auth", authRouter);
app.use("/api/public", publicRouter);
app.use("/api/volunteers", requireAdmin, volunteersRouter);
app.use("/api/tasks", requireAdmin, tasksRouter);
app.use("/api/assignments", requireAdmin, assignmentsRouter);
app.use("/api/participation", requireAdmin, participationRouter);
app.use("/api/stats", requireAdmin, statsRouter);
app.get("/api", (_req, res) => res.json({ ok: true, name: "SevaConnect API" }));

// ---- Static assets (css, js) ----
app.use(express.static(PUBLIC_DIR, { index: false }));

// ---- index.html with gateway rewriting ----
const INDEX_HTML = readFileSync(join(PUBLIC_DIR, "index.html"), "utf8");

app.get("/", (req, res) => {
  const port = req.query.XTransformPort;
  let html = INDEX_HTML;
  if (port) {
    // Append ?XTransformPort=<port> to all /css/... and /js/... asset URLs
    html = html.replace(
      /((?:href|src)="(\/(?:css|js)\/[^"]+?)")/g,
      (_m, full, path) => `${full.replace(path, path + "?XTransformPort=" + port)}`
    );
    // Inject a global so frontend API calls append the query too
    html = html.replace(
      "</head>",
      `<script>window.__GATEWAY_PORT__=${JSON.stringify(String(port))};</script></head>`
    );
  }
  res.type("html").send(html);
});

// ---- 404 fallback ----
app.use((req, res) => {
  if (req.url.startsWith("/api/")) return res.status(404).json({ error: "Not found" });
  res.status(404).send("Not found");
});

app.listen(PORT, () => {
  console.log(`\n  SevaConnect volunteer app running at:`);
  console.log(`    Standalone : http://localhost:${PORT}`);
  console.log(`    Via gateway: /?XTransformPort=${PORT}\n`);
  if (!adminCredentialsConfigured()) {
    console.warn("  Admin sign-in is unavailable until ADMIN_USERNAME and ADMIN_PASSWORD are set.");
  }
});
