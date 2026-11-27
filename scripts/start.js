import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createApiHandler } from "../backend/src/server.js";

const root = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
const { handleApi, close } = createApiHandler({
  dataDir: process.env.SNOW_DATA,
});

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const spaRoutes = new Set([
  "/",
  "/login",
  "/account",
  "/dispatch",
  "/admin",
]);

const port = Number(process.env.PORT || process.env.SNOW_WEB_PORT || 5174);
const host = process.env.HOST || "0.0.0.0";

const site = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");

    if (url.pathname === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ status: "ok" }));
    }

    if (url.pathname.startsWith("/api/")) {
      return await handleApi(req, res);
    }

    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405);
      return res.end();
    }

    let route = decodeURIComponent(url.pathname).replace(/\/+$/, "") || "/";
    if (spaRoutes.has(route)) route = "/index.html";

    const target = resolve(root, "." + route);
    if (
      !target.startsWith(resolve(root) + sep) ||
      !mime[extname(target)] ||
      !(await stat(target)).isFile()
    ) {
      // SPA fallback for any clean sub-route without extension
      if (!extname(route)) {
        const indexHtml = await readFile(resolve(root, "./index.html"));
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        });
        return res.end(req.method === "HEAD" ? undefined : indexHtml);
      }
      res.writeHead(404);
      return res.end();
    }

    const cacheControl = route.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "public, max-age=300";

    res.writeHead(200, {
      "Content-Type": mime[extname(target)],
      "Cache-Control": route === "/index.html" ? "no-cache" : cacheControl,
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : await readFile(target));
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});

const shutdown = () => {
  site.close(() => {
    close();
    process.exit(0);
  });
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

site.listen(port, host, () => {
  console.log(
    `Almaty Snowboard School listening on http://${host}:${port}/`
  );
});
