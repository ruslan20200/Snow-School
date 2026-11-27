import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { startApi } from "../backend/src/server.js";

const root = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
const api = startApi({ port: 0, dataDir: process.env.SNOW_DATA });
await once(api, "listening");

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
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

const port = Number(process.env.SNOW_WEB_PORT || 5174);
const site = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname.startsWith("/api/")) {
      const headers = {};
      for (const name of ["authorization", "content-type", "cookie"]) {
        if (req.headers[name]) headers[name] = req.headers[name];
      }
      const response = await fetch(
        "http://127.0.0.1:" + api.address().port + url.pathname + url.search,
        {
          method: req.method,
          headers,
          redirect: "error",
          ...(["POST", "PUT", "PATCH", "DELETE"].includes(req.method)
            ? { body: req, duplex: "half" }
            : {}),
        }
      );
      const outHeaders = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      };
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) outHeaders["Set-Cookie"] = setCookie;
      res.writeHead(response.status, outHeaders);
      return res.end(Buffer.from(await response.arrayBuffer()));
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
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      "Content-Type": mime[extname(target)],
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : await readFile(target));
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});

site.listen(port, "127.0.0.1", () => {
  console.log(
    `Almaty Snowboard School running at http://127.0.0.1:${port}/`
  );
});
