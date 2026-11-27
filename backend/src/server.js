import { createServer } from "node:http";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSessionCookie, parseCookies } from "./auth.js";
import { openSchoolDb } from "./db.js";
import { runLessonAdvisor } from "./ai-coach.js";

const rootEnvPath = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnvPath) && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(rootEnvPath);
  } catch {}
}

function readJson(req, maxBytes = 32768) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

export function createApiHandler({ dataDir } = {}) {
  const resolvedDir =
    dataDir ||
    process.env.SNOW_DATA ||
    fileURLToPath(new URL("../data", import.meta.url));
  mkdirSync(resolvedDir, { recursive: true });

  const store = openSchoolDb(join(resolvedDir, "almaty-snow-school.sqlite"));

  async function handleApi(req, res) {
    const isSecure =
      req.headers["x-forwarded-proto"] === "https" || Boolean(req.socket?.encrypted);

    const send = (status, body, extraHeaders = {}) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...extraHeaders,
      });
      res.end(JSON.stringify(body));
    };

    const makeCookie = (token) => {
      const base = buildSessionCookie(token);
      return isSecure ? `${base}; Secure` : base;
    };

    try {
      const urlObj = new URL(req.url || "/", "http://127.0.0.1");
      const path = urlObj.pathname;
      const cookies = parseCookies(req.headers.cookie || "");
      const currentUser = store.getUserBySession(cookies.snow_sid);

      // 1. Public Endpoints
      if (path === "/api/public" && req.method === "GET") {
        return send(200, { ...store.publicState(), currentUser });
      }

      if (path === "/api/telemetry" && req.method === "POST") {
        const body = await readJson(req).catch(() => ({}));
        store.recordTelemetry(body);
        return send(200, { ok: true });
      }

      if (path === "/api/advisor" && req.method === "POST") {
        if (!currentUser) {
          return send(401, {
            error: "Войдите в аккаунт, чтобы пользоваться подбором с Gemini AI",
          });
        }
        const body = await readJson(req).catch(() => ({}));
        const state = store.publicState();
        if (body.visitId) {
          store.recordTelemetry({
            visitId: body.visitId,
            section: "simulator",
            interacted: true,
            kind: "advisor_query",
            discipline: body.disciplineHint || "",
            meta: String(body.prompt || "").slice(0, 160),
          });
        }
        const advice = await runLessonAdvisor({
          prompt: body.prompt || "",
          disciplineHint: body.disciplineHint,
          angleHint: body.angleHint,
          publicState: state,
        });
        return send(200, advice);
      }

      if (path === "/api/bookings" && req.method === "POST") {
        if (!currentUser) {
          return send(401, {
            error: "Для записи на занятие войдите в аккаунт или зарегистрируйтесь",
          });
        }
        const body = await readJson(req).catch(() => ({}));
        const created = store.createBooking(body, currentUser);
        if (created.error) return send(400, { error: created.error });
        return send(201, created);
      }

      // 2. Auth Endpoints
      if (path === "/api/auth/me" && req.method === "GET") {
        return send(200, { user: currentUser });
      }

      if (path === "/api/auth/login" && req.method === "POST") {
        const body = await readJson(req).catch(() => ({}));
        const result = store.loginUser(body);
        if (result.error) return send(401, { error: result.error });
        return send(
          200,
          { user: result.user },
          { "Set-Cookie": makeCookie(result.token) }
        );
      }

      if (path === "/api/auth/register" && req.method === "POST") {
        const body = await readJson(req).catch(() => ({}));
        const result = store.registerUser(body);
        if (result.error) return send(400, { error: result.error });
        return send(
          201,
          { user: result.user },
          { "Set-Cookie": makeCookie(result.token) }
        );
      }

      if (path === "/api/auth/logout" && req.method === "POST") {
        store.logoutSession(cookies.snow_sid);
        return send(200, { ok: true }, { "Set-Cookie": makeCookie("") });
      }

      // 3. Student Account (/api/account/*)
      if (path.startsWith("/api/account")) {
        if (!currentUser) {
          return send(401, { error: "Войдите в аккаунт для управления записями" });
        }
        if (path === "/api/account/bookings" && req.method === "GET") {
          return send(200, {
            user: currentUser,
            bookings: store.getUserBookings(currentUser),
          });
        }
        const updMatch = path.match(/^\/api\/account\/bookings\/([A-Z0-9-]+)$/);
        if (updMatch && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          const r = store.updateOwnBooking(updMatch[1], currentUser, body);
          if (r.error) return send(400, r);
          return send(200, r);
        }
        const cancelMatch = path.match(
          /^\/api\/account\/bookings\/([A-Z0-9-]+)\/cancel$/
        );
        if (cancelMatch && req.method === "POST") {
          const r = store.cancelOwnBooking(cancelMatch[1], currentUser);
          if (r.error) return send(400, r);
          return send(200, {
            ok: true,
            bookings: store.getUserBookings(currentUser),
          });
        }
        return send(404, { error: "Маршрут кабинета не найден" });
      }

      // 4. Dispatcher & Instructor Role (/api/dispatch/*)
      if (path.startsWith("/api/dispatch")) {
        if (!currentUser) {
          return send(401, { error: "Требуется авторизация сотрудника" });
        }
        if (!["dispatcher", "admin"].includes(currentUser.role)) {
          return send(403, {
            error: "Доступ к пульту разрешён только диспетчерам и администраторам",
          });
        }

        if (path === "/api/dispatch/overview" && req.method === "GET") {
          return send(200, { user: currentUser, ...store.getDispatchData() });
        }

        if (path === "/api/dispatch/weather" && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          store.updateSettings(body);
          return send(200, { ok: true, ...store.getDispatchData() });
        }

        if (path === "/api/dispatch/slots" && req.method === "POST") {
          const body = await readJson(req).catch(() => ({}));
          const r = store.createSlot(body);
          if (r.error) return send(400, r);
          return send(201, { ok: true, ...store.getDispatchData() });
        }

        const slotMatch = path.match(/^\/api\/dispatch\/slots\/([a-z0-9-]+)$/);
        if (slotMatch && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          const r = store.updateSlot(slotMatch[1], body);
          if (r.error) return send(400, r);
          return send(200, { ok: true, ...store.getDispatchData() });
        }
        if (slotMatch && req.method === "DELETE") {
          const r = store.deleteSlot(slotMatch[1]);
          if (r.error) return send(400, r);
          return send(200, { ok: true, ...store.getDispatchData() });
        }

        const bMatch = path.match(/^\/api\/dispatch\/bookings\/([A-Z0-9-]+)$/);
        if (bMatch && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          const r = store.updateBookingByStaff(bMatch[1], body);
          if (r.error) return send(400, r);
          return send(200, { ok: true, ...store.getDispatchData() });
        }

        return send(404, { error: "Неизвестный маршрут пульта" });
      }

      // 5. Strict Admin-Only Endpoints (/api/admin/*)
      if (path.startsWith("/api/admin")) {
        if (!currentUser) {
          return send(401, { error: "Требуется вход администратора" });
        }
        if (currentUser.role !== "admin") {
          return send(403, {
            error: "Раздел доступен только владельцу / главному администратору",
          });
        }

        if (path === "/api/admin/dashboard" && req.method === "GET") {
          return send(200, { user: currentUser, ...store.getAdminAnalytics() });
        }

        if (path === "/api/admin/settings" && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          store.updateSettings(body);
          return send(200, { ok: true, ...store.getAdminAnalytics() });
        }

        const tDraftMatch = path.match(/^\/api\/admin\/tariffs\/([a-z0-9-]+)$/);
        if (tDraftMatch && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          const r = store.saveTariffDraft(tDraftMatch[1], body);
          if (r.error) return send(400, r);
          return send(200, { ok: true, ...store.getAdminAnalytics() });
        }

        const tPubMatch = path.match(
          /^\/api\/admin\/tariffs\/([a-z0-9-]+)\/publish$/
        );
        if (tPubMatch && req.method === "POST") {
          const r = store.publishTariff(tPubMatch[1]);
          if (r.error) return send(400, r);
          return send(200, { ok: true, ...store.getAdminAnalytics() });
        }

        const roleMatch = path.match(/^\/api\/admin\/users\/(\d+)\/role$/);
        if (roleMatch && req.method === "PUT") {
          const body = await readJson(req).catch(() => ({}));
          const r = store.updateUserRole(
            Number(roleMatch[1]),
            body.role,
            currentUser.id
          );
          if (r.error) return send(400, r);
          return send(200, { ok: true, ...store.getAdminAnalytics() });
        }

        return send(404, { error: "Неизвестный маршрут администратора" });
      }

      return send(404, { error: "Маршрут API не найден" });
    } catch (err) {
      return send(500, { error: "Ошибка сервера: " + err.message });
    }
  }

  return {
    handleApi,
    close: () => store.close(),
  };
}

export function startApi({ port = 4320, host = "127.0.0.1", dataDir } = {}) {
  const { handleApi, close } = createApiHandler({ dataDir });
  const server = createServer(handleApi);
  server.on("close", close);
  server.listen(port, host);
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startApi({ port: Number(process.env.SNOW_API_PORT || 4320) });
}
