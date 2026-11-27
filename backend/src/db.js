import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { hashPassword, verifyPassword, generateSessionToken } from "./auth.js";
import {
  INITIAL_DIRECTIONS,
  INITIAL_FAQS,
  INITIAL_GUIDES,
  INITIAL_RESORTS,
  INITIAL_SETTINGS,
  INITIAL_SLOTS,
  INITIAL_TARIFFS,
} from "./seed.js";

const VALID_ROLES = ["user", "dispatcher", "admin"];
const VALID_STATUSES = [
  "new",
  "prepaid_30",
  "on_slope",
  "completed",
  "cancelled",
];
const VALID_SECTIONS = [
  "hero",
  "directions",
  "prices",
  "simulator",
  "schedule",
  "resorts",
  "faq",
];

export function openSchoolDb(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      preferred_discipline TEXT NOT NULL DEFAULT 'snowboard',
      skill_angle INTEGER NOT NULL DEFAULT 20,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tariffs (
      id TEXT PRIMARY KEY,
      published TEXT NOT NULL,
      draft TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_blocks (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS slots (
      id TEXT PRIMARY KEY,
      tariff_id TEXT NOT NULL,
      format TEXT NOT NULL,
      discipline TEXT NOT NULL,
      resort TEXT NOT NULL,
      date_label TEXT NOT NULL,
      time_label TEXT NOT NULL,
      period TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      sector TEXT NOT NULL,
      elevation_m INTEGER NOT NULL,
      max_seats INTEGER NOT NULL,
      booked_seats INTEGER NOT NULL DEFAULT 0,
      level_min INTEGER NOT NULL DEFAULT 5,
      level_max INTEGER NOT NULL DEFAULT 60
    );

    CREATE TABLE IF NOT EXISTS bookings (
      code TEXT PRIMARY KEY,
      user_id INTEGER,
      slot_id TEXT NOT NULL,
      tariff_id TEXT NOT NULL,
      format TEXT NOT NULL,
      discipline TEXT NOT NULL,
      resort TEXT NOT NULL,
      rider_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      riders_count INTEGER NOT NULL,
      seats_reserved INTEGER NOT NULL,
      total_kzt INTEGER NOT NULL,
      prepay_kzt INTEGER NOT NULL,
      skill_angle INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      plan_summary TEXT NOT NULL DEFAULT '',
      visit_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      device TEXT NOT NULL DEFAULT 'Desktop',
      last_section TEXT NOT NULL DEFAULT 'hero',
      total_seconds INTEGER NOT NULL DEFAULT 0,
      converted INTEGER NOT NULL DEFAULT 0,
      day_key TEXT NOT NULL,
      started_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS section_engagement (
      visit_id TEXT NOT NULL,
      section TEXT NOT NULL,
      dwell_seconds INTEGER NOT NULL DEFAULT 0,
      interactions INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (visit_id, section)
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      visit_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      section TEXT NOT NULL DEFAULT 'hero',
      discipline TEXT NOT NULL DEFAULT '',
      meta TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `);

  // 1. Seed Settings & Content
  if (db.prepare("SELECT count(*) AS n FROM settings").get().n === 0) {
    db.prepare("INSERT INTO settings (key, value) VALUES ('main', ?)").run(
      JSON.stringify({ ...INITIAL_SETTINGS, updatedAt: Date.now() })
    );
  }

  if (db.prepare("SELECT count(*) AS n FROM content_blocks").get().n === 0) {
    const insBlock = db.prepare(
      "INSERT INTO content_blocks (key, value) VALUES (?, ?)"
    );
    insBlock.run("directions", JSON.stringify(INITIAL_DIRECTIONS));
    insBlock.run("resorts", JSON.stringify(INITIAL_RESORTS));
    insBlock.run("guides", JSON.stringify(INITIAL_GUIDES));
    insBlock.run("faqs", JSON.stringify(INITIAL_FAQS));
  }

  if (db.prepare("SELECT count(*) AS n FROM tariffs").get().n === 0) {
    const insTariff = db.prepare(
      "INSERT INTO tariffs (id, published, draft, version, updated_at) VALUES (?, ?, ?, 1, unixepoch())"
    );
    for (const t of INITIAL_TARIFFS) {
      const s = JSON.stringify(t);
      insTariff.run(t.id, s, s);
    }
  }

  if (db.prepare("SELECT count(*) AS n FROM slots").get().n === 0) {
    const insSlot = db.prepare(`
      INSERT INTO slots (
        id, tariff_id, format, discipline, resort, date_label, time_label,
        period, instructor_name, sector, elevation_m, max_seats, booked_seats,
        level_min, level_max
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of INITIAL_SLOTS) {
      insSlot.run(
        s.id,
        s.tariffId,
        s.format,
        s.discipline,
        s.resort,
        s.dateLabel,
        s.timeLabel,
        s.period,
        s.instructorName,
        s.sector,
        s.elevationM,
        s.maxSeats,
        s.bookedSeats,
        s.levelMin,
        s.levelMax
      );
    }
  }

  // 2. Seed Accounts (Admin, Dispatcher Artur Kovalevskiy, Demo Client Arman)
  if (db.prepare("SELECT count(*) AS n FROM users").get().n === 0) {
    const insUser = db.prepare(`
      INSERT INTO users (email, name, phone, password_hash, role, preferred_discipline, skill_angle, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, unixepoch())
    `);
    insUser.run(
      process.env.ADMIN_EMAIL || "admin@snow-school.kz",
      "Администратор Школы",
      "+7 777 525 98 85",
      hashPassword(process.env.ADMIN_PASSWORD || "Admin2026!"),
      "admin",
      "snowboard",
      45
    );
    insUser.run(
      process.env.DISPATCH_EMAIL || "artur@snow-school.kz",
      "Артур Ковалевский",
      "+7 777 525 98 85",
      hashPassword(process.env.DISPATCH_PASSWORD || "Slope2026!"),
      "dispatcher",
      "snowboard",
      55
    );
    const clientInfo = insUser.run(
      "arman@client.kz",
      "Арман Сатпаев",
      "+7 701 412 88 90",
      hashPassword("Rider2026!"),
      "user",
      "snowboard",
      24
    );

    // Seed realistic initial bookings for history & admin charts
    const insBook = db.prepare(`
      INSERT INTO bookings (
        code, user_id, slot_id, tariff_id, format, discipline, resort,
        rider_name, phone, riders_count, seats_reserved, total_kzt, prepay_kzt,
        skill_angle, notes, plan_summary, visit_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const nowSec = Math.floor(Date.now() / 1000);
    insBook.run(
      "ASS-8410",
      clientInfo.lastInsertRowid,
      "slot-sat-1000-grp-snb",
      "grp-120",
      "group",
      "snowboard",
      "Шымбулак",
      "Арман Сатпаев",
      "+7 701 412 88 90",
      2,
      2,
      80000,
      24000,
      24,
      "Свои шлемы есть, доски возьмём в прокате на Медеу",
      "00–25 мин: Калибровка стойки | 25–80 мин: Чистая смена канта | 80–120 мин: Раскатка Комби-1",
      "seed-visit-1",
      "prepaid_30",
      nowSec - 86400 * 2
    );
    insBook.run(
      "ASS-8392",
      null,
      "slot-sat-1030-grp-ski",
      "grp-120",
      "group",
      "ski",
      "Шымбулак",
      "Диана М.",
      "+7 707 991 12 04",
      2,
      2,
      80000,
      24000,
      18,
      "Нужна помощь с подбором лыжных ботинок",
      "2 часа горные лыжи в мини-группе",
      "seed-visit-2",
      "completed",
      nowSec - 86400 * 4
    );
    insBook.run(
      "ASS-8405",
      null,
      "slot-sat-0900-ind-snb",
      "ind-120",
      "individual",
      "snowboard",
      "Ак-Булак",
      "Тимур Ержанов",
      "+7 701 208 44 19",
      1,
      0,
      60000,
      18000,
      36,
      "Хочу поставить карвинг на жёстком склоне",
      "Индивидуально 2 часа",
      "seed-visit-3",
      "prepaid_30",
      nowSec - 86400
    );
  }

  // 3. Seed 14-day pre-season realistic behavioral telemetry so charts show meaningful trends immediately
  if (db.prepare("SELECT count(*) AS n FROM visits").get().n === 0) {
    const sources = [
      "Поиск Google",
      "Прямой вход",
      "Instagram",
      "almaty-travel.kz",
    ];
    const stopSections = [
      "hero",
      "directions",
      "prices",
      "simulator",
      "schedule",
      "resorts",
      "faq",
    ];
    // Weighted drop-off distribution (most stop at prices or schedule, fewer exit immediately on hero)
    const sectionWeights = [14, 18, 28, 22, 26, 12, 9];
    const insVisit = db.prepare(`
      INSERT INTO visits (id, source, device, last_section, total_seconds, converted, day_key, started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insEng = db.prepare(`
      INSERT INTO section_engagement (visit_id, section, dwell_seconds, interactions)
      VALUES (?, ?, ?, ?)
    `);

    db.exec("BEGIN");
    const todayMs = Date.now();
    const dailyCounts = [14, 17, 15, 21, 19, 26, 31, 22, 24, 29, 34, 38, 42, 27];
    let vIdx = 0;

    for (let d = 0; d < 14; d++) {
      const dayDate = new Date(todayMs - (13 - d) * 86400000);
      const dayKey = dayDate.toISOString().slice(0, 10);
      const count = dailyCounts[d];

      for (let i = 0; i < count; i++) {
        vIdx++;
        const vid = `hist-${d}-${i}`;
        const src =
          sources[(vIdx * 7 + d) % (vIdx % 5 === 0 ? 4 : 3)];
        const device = vIdx % 3 === 0 ? "Desktop" : "Mobile";

        // Pick stop section deterministically
        const totalW = sectionWeights.reduce((a, b) => a + b, 0);
        let pick = (vIdx * 19 + d * 11) % totalW;
        let stopIdx = 0;
        for (let s = 0; s < sectionWeights.length; s++) {
          if (pick < sectionWeights[s]) {
            stopIdx = s;
            break;
          }
          pick -= sectionWeights[s];
        }
        const lastSec = stopSections[stopIdx];
        const converted = stopIdx >= 4 && vIdx % 6 === 0 ? 1 : 0;

        let totalSec = 0;
        for (let s = 0; s <= stopIdx; s++) {
          const secName = stopSections[s];
          const baseDwell =
            secName === "prices"
              ? 34
              : secName === "simulator"
                ? 42
                : secName === "schedule"
                  ? 38
                  : secName === "directions"
                    ? 27
                    : 18;
          const dwell = baseDwell + ((vIdx * 13 + s * 7) % 19);
          totalSec += dwell;
          const inter =
            secName === "simulator" || secName === "schedule" || secName === "prices"
              ? 1 + (vIdx % 2)
              : vIdx % 3 === 0
                ? 1
                : 0;
          insEng.run(vid, secName, dwell, inter);
        }

        insVisit.run(
          vid,
          src,
          device,
          lastSec,
          totalSec,
          converted,
          dayKey,
          Math.floor(dayDate.getTime() / 1000) + i * 600
        );
      }
    }
    db.exec("COMMIT");
  }

  function getSettings() {
    const row = db
      .prepare("SELECT value FROM settings WHERE key = 'main'")
      .get();
    return row ? JSON.parse(row.value) : { ...INITIAL_SETTINGS };
  }

  function getBlock(key, fallback) {
    const row = db
      .prepare("SELECT value FROM content_blocks WHERE key = ?")
      .get(key);
    return row ? JSON.parse(row.value) : fallback;
  }

  function getPublishedTariffs() {
    return db
      .prepare("SELECT published, version FROM tariffs ORDER BY rowid ASC")
      .all()
      .map((r) => ({ ...JSON.parse(r.published), version: r.version }));
  }

  function getAllTariffsForAdmin() {
    return db
      .prepare(
        "SELECT id, published, draft, version, updated_at FROM tariffs ORDER BY rowid ASC"
      )
      .all()
      .map((r) => ({
        id: r.id,
        version: r.version,
        updatedAt: r.updated_at,
        published: JSON.parse(r.published),
        draft: JSON.parse(r.draft),
        hasDraftChanges: r.published !== r.draft,
      }));
  }

  function decorateSlots(settings, tariffs) {
    const tMap = Object.fromEntries(tariffs.map((t) => [t.id, t]));
    const storm = settings.weatherMode === "storm_upper";

    return db
      .prepare(
        "SELECT * FROM slots ORDER BY CASE period WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END, time_label ASC"
      )
      .all()
      .map((row) => {
        const tariff = tMap[row.tariff_id];
        const weatherShifted = storm && row.sector === "upper";
        const remainingSeats = Math.max(0, row.max_seats - row.booked_seats);
        return {
          id: row.id,
          tariffId: row.tariff_id,
          tariffTitle: tariff?.title || row.tariff_id,
          durationLabel: tariff?.durationLabel || "2 часа",
          durationMin: tariff?.durationMin || 120,
          priceKzt: tariff?.priceKzt || 45000,
          pricingUnit: tariff?.pricingUnit || "за урок",
          format: row.format,
          discipline: row.discipline,
          resort: row.resort,
          dateLabel: row.date_label,
          timeLabel: row.time_label,
          period: row.period,
          instructorName: row.instructor_name,
          sector: row.sector,
          effectiveSector: weatherShifted ? "mid" : row.sector,
          elevationM: weatherShifted ? 2650 : row.elevation_m,
          weatherShifted,
          shiftNote: weatherShifted
            ? "Верхний перевал закрыт по ветру — занятие перенесено на защищённый средний склон"
            : "",
          maxSeats: row.max_seats,
          bookedSeats: row.booked_seats,
          remainingSeats,
          levelMin: row.level_min,
          levelMax: row.level_max,
        };
      });
  }

  function publicState() {
    const settings = getSettings();
    const tariffs = getPublishedTariffs();
    return {
      settings,
      directions: getBlock("directions", INITIAL_DIRECTIONS),
      tariffs,
      resorts: getBlock("resorts", INITIAL_RESORTS),
      guides: getBlock("guides", INITIAL_GUIDES),
      faqs: getBlock("faqs", INITIAL_FAQS),
      slots: decorateSlots(settings, tariffs),
    };
  }

  // AUTHENTICATION & RBAC
  function sanitizeUser(row) {
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      role: row.role,
      preferredDiscipline: row.preferred_discipline,
      skillAngle: row.skill_angle,
      createdAt: row.created_at,
    };
  }

  function getUserBySession(token) {
    if (!token) return null;
    const row = db
      .prepare(`
        SELECT u.* FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > unixepoch()
      `)
      .get(String(token));
    return sanitizeUser(row);
  }

  function createSessionForUser(userId) {
    const token = generateSessionToken();
    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
    db.prepare(
      "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, unixepoch())"
    ).run(token, userId, expiresAt);
    return token;
  }

  function loginUser({ email, password }) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const row = db
      .prepare("SELECT * FROM users WHERE lower(email) = ?")
      .get(cleanEmail);
    if (!row || !verifyPassword(String(password || ""), row.password_hash)) {
      return { error: "Неверный email или пароль" };
    }
    const token = createSessionForUser(row.id);
    return { user: sanitizeUser(row), token };
  }

  function registerUser({ name, email, phone = "", password }) {
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPhone = String(phone || "").trim().slice(0, 30);
    const rawPass = String(password || "");

    if (cleanName.length < 2 || cleanName.length > 80) {
      return { error: "Укажите ваше имя (от 2 символов)" };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { error: "Укажите корректный email" };
    }
    if (rawPass.length < 6) {
      return { error: "Пароль должен содержать минимум 6 символов" };
    }

    const exists = db
      .prepare("SELECT id FROM users WHERE lower(email) = ?")
      .get(cleanEmail);
    if (exists) {
      return { error: "Аккаунт с этим email уже зарегистрирован — войдите" };
    }

    const info = db
      .prepare(`
        INSERT INTO users (email, name, phone, password_hash, role, preferred_discipline, skill_angle, created_at)
        VALUES (?, ?, ?, ?, 'user', 'snowboard', 20, unixepoch())
      `)
      .run(cleanEmail, cleanName, cleanPhone, hashPassword(rawPass));

    const userRow = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(info.lastInsertRowid);
    const token = createSessionForUser(userRow.id);
    return { user: sanitizeUser(userRow), token };
  }

  function logoutSession(token) {
    if (!token) return;
    db.prepare("DELETE FROM sessions WHERE token = ?").run(String(token));
  }

  // TELEMETRY & ENGAGEMENT TRACKING
  function recordTelemetry(payload) {
    const visitId = String(payload.visitId || "").slice(0, 64);
    if (!visitId) return false;

    const source = [
      "Поиск Google",
      "Прямой вход",
      "Instagram",
      "almaty-travel.kz",
    ].includes(payload.source)
      ? payload.source
      : "Прямой вход";
    const device = payload.device === "Mobile" ? "Mobile" : "Desktop";
    const section = VALID_SECTIONS.includes(payload.section)
      ? payload.section
      : "hero";
    const dwell = Number.isInteger(payload.dwellSeconds)
      ? Math.max(0, Math.min(60, payload.dwellSeconds))
      : 0;
    const interacted = payload.interacted ? 1 : 0;
    const dayKey = new Date().toISOString().slice(0, 10);

    db.prepare(`
      INSERT INTO visits (id, source, device, last_section, total_seconds, converted, day_key, started_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, unixepoch())
      ON CONFLICT(id) DO UPDATE SET
        last_section = excluded.last_section,
        total_seconds = visits.total_seconds + ?
    `).run(visitId, source, device, section, dwell, dayKey, dwell);

    if (dwell > 0 || interacted > 0) {
      db.prepare(`
        INSERT INTO section_engagement (visit_id, section, dwell_seconds, interactions)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(visit_id, section) DO UPDATE SET
          dwell_seconds = section_engagement.dwell_seconds + excluded.dwell_seconds,
          interactions = section_engagement.interactions + excluded.interactions
      `).run(visitId, section, dwell, interacted);
    }

    if (payload.kind) {
      const eid = String(payload.id || randomBytes(8).toString("hex"));
      db.prepare(`
        INSERT OR IGNORE INTO events (id, visit_id, kind, section, discipline, meta, created_at)
        VALUES (?, ?, ?, ?, ?, ?, unixepoch())
      `).run(
        eid,
        visitId,
        String(payload.kind).slice(0, 40),
        section,
        String(payload.discipline || "").slice(0, 20),
        String(payload.meta || "").slice(0, 180)
      );
    }
    return true;
  }

  // BOOKINGS
  function createBooking(input, currentUser = null) {
    const slotId = String(input.slotId || "");
    const riderName = String(input.riderName || currentUser?.name || "").trim();
    const phone = String(input.phone || currentUser?.phone || "").trim();
    const ridersCount = Number(input.ridersCount || 1);
    const skillAngle = Math.max(
      5,
      Math.min(60, Math.round(Number(input.skillAngle ?? 20)))
    );
    const notes = String(input.notes || "").trim().slice(0, 400);
    const planSummary = String(input.planSummary || "").trim().slice(0, 500);
    const visitId = String(input.visitId || "").slice(0, 64);

    if (riderName.length < 2 || riderName.length > 80) {
      return { error: "Укажите имя (минимум 2 символа)" };
    }
    if (!/^\+?[0-9][0-9\s()-]{8,20}$/.test(phone)) {
      return { error: "Укажите телефон для связи в WhatsApp" };
    }
    if (!Number.isInteger(ridersCount) || ridersCount < 1 || ridersCount > 5) {
      return { error: "Число участников должно быть от 1 до 5" };
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      const slot = db.prepare("SELECT * FROM slots WHERE id = ?").get(slotId);
      if (!slot) {
        db.exec("ROLLBACK");
        return { error: "Слот не найден" };
      }

      const tRow = db
        .prepare("SELECT published FROM tariffs WHERE id = ?")
        .get(slot.tariff_id);
      const tariff = tRow ? JSON.parse(tRow.published) : null;
      if (!tariff) {
        db.exec("ROLLBACK");
        return { error: "Тариф не найден" };
      }

      const seatsNeeded = slot.format === "group" ? ridersCount : 1;
      const remaining = slot.max_seats - slot.booked_seats;
      if (remaining < seatsNeeded) {
        db.exec("ROLLBACK");
        return {
          error:
            slot.format === "group"
              ? `В этой группе осталось только ${remaining} своб. мест`
              : "Это индивидуальное окно уже занято",
        };
      }

      const totalKzt =
        slot.format === "group"
          ? tariff.priceKzt * ridersCount
          : tariff.priceKzt;
      const prepayKzt = Math.round(totalKzt * 0.3);
      const code = "ASS-" + randomBytes(2).toString("hex").toUpperCase();

      db.prepare(
        "UPDATE slots SET booked_seats = booked_seats + ? WHERE id = ?"
      ).run(seatsNeeded, slotId);

      db.prepare(`
        INSERT INTO bookings (
          code, user_id, slot_id, tariff_id, format, discipline, resort,
          rider_name, phone, riders_count, seats_reserved, total_kzt, prepay_kzt,
          skill_angle, notes, plan_summary, visit_id, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', unixepoch())
      `).run(
        code,
        currentUser?.id || null,
        slotId,
        slot.tariff_id,
        slot.format,
        slot.discipline,
        slot.resort,
        riderName,
        phone,
        ridersCount,
        seatsNeeded,
        totalKzt,
        prepayKzt,
        skillAngle,
        notes,
        planSummary,
        visitId
      );

      if (visitId) {
        db.prepare("UPDATE visits SET converted = 1 WHERE id = ?").run(visitId);
      }

      if (currentUser?.id) {
        db.prepare(
          "UPDATE users SET phone = CASE WHEN phone = '' THEN ? ELSE phone END, preferred_discipline = ?, skill_angle = ? WHERE id = ?"
        ).run(phone, slot.discipline, skillAngle, currentUser.id);
      }

      db.exec("COMMIT");

      const settings = getSettings();
      const waMsg = encodeURIComponent(
        `Здравствуйте, Артур! Заявка ${code} с сайта Almaty Snowboard School.\n` +
          `Тариф: ${tariff.title}\n` +
          `Снаряд: ${slot.discipline === "ski" ? "Горные лыжи" : "Сноуборд"}\n` +
          `Курорт и время: ${slot.resort}, ${slot.date_label} (${slot.time_label})\n` +
          `Участников: ${ridersCount} · Сумма: ${totalKzt.toLocaleString("ru-RU")} ₸ (предоплата 30% TipTop Pay: ${prepayKzt.toLocaleString("ru-RU")} ₸)\n` +
          `Имя: ${riderName}`
      );

      return {
        booking: {
          code,
          tariffTitle: tariff.title,
          resort: slot.resort,
          dateLabel: slot.date_label,
          timeLabel: slot.time_label,
          discipline: slot.discipline,
          format: slot.format,
          riderName,
          phone,
          ridersCount,
          totalKzt,
          prepayKzt,
          onSlopeKzt: totalKzt - prepayKzt,
          status: "new",
        },
        whatsappUrl: `https://wa.me/${settings.whatsappNumber}?text=${waMsg}`,
      };
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      return { error: "Ошибка сохранения: " + err.message };
    }
  }

  function getUserBookings(user) {
    if (!user) return [];
    const settings = getSettings();
    const tariffs = getPublishedTariffs();
    const slots = decorateSlots(settings, tariffs);
    const slotMap = Object.fromEntries(slots.map((s) => [s.id, s]));

    return db
      .prepare(
        "SELECT * FROM bookings WHERE user_id = ? OR (phone <> '' AND phone = ?) ORDER BY created_at DESC"
      )
      .all(user.id, user.phone || "__none__")
      .map((b) => {
        const sl = slotMap[b.slot_id];
        return {
          code: b.code,
          tariffTitle: sl?.tariffTitle || b.tariff_id,
          resort: b.resort,
          timeLabel: sl ? `${sl.dateLabel} · ${sl.timeLabel}` : b.slot_id,
          discipline: b.discipline,
          format: b.format,
          ridersCount: b.riders_count,
          totalKzt: b.total_kzt,
          prepayKzt: b.prepay_kzt,
          status: b.status,
          planSummary: b.plan_summary,
          weatherShifted: Boolean(sl?.weatherShifted),
          createdAt: b.created_at,
        };
      });
  }

  function cancelOwnBooking(code, user) {
    const row = db
      .prepare("SELECT * FROM bookings WHERE code = ? AND user_id = ?")
      .get(code, user.id);
    if (!row) return { error: "Запись не найдена в вашем аккаунте" };
    return updateBookingStatus(code, "cancelled");
  }

  // DISPATCH & ADMIN OPERATIONS
  function updateBookingStatus(code, status) {
    if (!VALID_STATUSES.includes(status)) {
      return { error: "Недопустимый статус" };
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      const existing = db
        .prepare("SELECT * FROM bookings WHERE code = ?")
        .get(code);
      if (!existing) {
        db.exec("ROLLBACK");
        return { error: "Запись не найдена" };
      }
      if (existing.status !== "cancelled" && status === "cancelled") {
        db.prepare(
          "UPDATE slots SET booked_seats = MAX(0, booked_seats - ?) WHERE id = ?"
        ).run(existing.seats_reserved, existing.slot_id);
      } else if (existing.status === "cancelled" && status !== "cancelled") {
        const slot = db
          .prepare("SELECT * FROM slots WHERE id = ?")
          .get(existing.slot_id);
        if (
          !slot ||
          slot.max_seats - slot.booked_seats < existing.seats_reserved
        ) {
          db.exec("ROLLBACK");
          return { error: "Свободных мест в этом окне уже нет" };
        }
        db.prepare(
          "UPDATE slots SET booked_seats = booked_seats + ? WHERE id = ?"
        ).run(existing.seats_reserved, existing.slot_id);
      }
      db.prepare("UPDATE bookings SET status = ? WHERE code = ?").run(
        status,
        code
      );
      db.exec("COMMIT");
      return { ok: true };
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      return { error: err.message };
    }
  }

  function updateSettings(patch) {
    const cur = getSettings();
    const updated = {
      ...cur,
      weatherMode:
        patch.weatherMode === "storm_upper" ? "storm_upper" : "optimal",
      freshSnowCm: Number.isInteger(patch.freshSnowCm)
        ? Math.max(0, Math.min(150, patch.freshSnowCm))
        : cur.freshSnowCm,
      tempC: Number.isInteger(patch.tempC)
        ? Math.max(-35, Math.min(15, patch.tempC))
        : cur.tempC,
      windMs: Number.isInteger(patch.windMs)
        ? Math.max(0, Math.min(40, patch.windMs))
        : cur.windMs,
      heroLead:
        typeof patch.heroLead === "string" && patch.heroLead.trim().length >= 10
          ? patch.heroLead.trim().slice(0, 360)
          : cur.heroLead,
      phoneDisplay:
        typeof patch.phoneDisplay === "string" && patch.phoneDisplay.trim().length >= 8
          ? patch.phoneDisplay.trim().slice(0, 32)
          : cur.phoneDisplay,
      updatedAt: Date.now(),
    };
    db.prepare("UPDATE settings SET value = ? WHERE key = 'main'").run(
      JSON.stringify(updated)
    );
    return updated;
  }

  function saveTariffDraft(id, patch) {
    const row = db.prepare("SELECT draft FROM tariffs WHERE id = ?").get(id);
    if (!row) return { error: "Тариф не найден" };
    const cur = JSON.parse(row.draft);
    const next = {
      ...cur,
      title:
        typeof patch.title === "string" && patch.title.trim().length >= 4
          ? patch.title.trim().slice(0, 120)
          : cur.title,
      subtitle:
        typeof patch.subtitle === "string" && patch.subtitle.trim().length >= 6
          ? patch.subtitle.trim().slice(0, 280)
          : cur.subtitle,
      priceKzt: Number.isInteger(patch.priceKzt)
        ? Math.max(5000, Math.min(600000, patch.priceKzt))
        : cur.priceKzt,
      durationLabel:
        typeof patch.durationLabel === "string" && patch.durationLabel.trim()
          ? patch.durationLabel.trim().slice(0, 40)
          : cur.durationLabel,
    };
    db.prepare(
      "UPDATE tariffs SET draft = ?, version = version + 1, updated_at = unixepoch() WHERE id = ?"
    ).run(JSON.stringify(next), id);
    return { ok: true };
  }

  function publishTariff(id) {
    const row = db.prepare("SELECT draft FROM tariffs WHERE id = ?").get(id);
    if (!row) return { error: "Тариф не найден" };
    db.prepare(
      "UPDATE tariffs SET published = draft, version = version + 1, updated_at = unixepoch() WHERE id = ?"
    ).run(id);
    return { ok: true };
  }

  function createSlot(input) {
    const tariffId = String(input.tariffId || "grp-120");
    const tRow = db
      .prepare("SELECT published FROM tariffs WHERE id = ?")
      .get(tariffId);
    if (!tRow) return { error: "Выберите существующий тариф" };
    const tariff = JSON.parse(tRow.published);

    const discipline = input.discipline === "ski" ? "ski" : "snowboard";
    const resort = [
      "Шымбулак",
      "Ак-Булак",
      "Ой-Карагай",
      "Лесная Сказка",
    ].includes(input.resort)
      ? input.resort
      : "Шымбулак";
    const dateLabel = String(input.dateLabel || "Воскресенье · 29 ноя")
      .trim()
      .slice(0, 32);
    const timeLabel = String(input.timeLabel || "11:00–13:00")
      .trim()
      .slice(0, 32);
    const period = ["morning", "afternoon", "evening"].includes(input.period)
      ? input.period
      : "morning";
    const instructorName = String(
      input.instructorName || "Артур Ковалевский"
    )
      .trim()
      .slice(0, 60);
    const sector = ["lower", "mid", "upper"].includes(input.sector)
      ? input.sector
      : "mid";
    const elevationM = sector === "upper" ? 3200 : sector === "mid" ? 2650 : 2260;
    const maxSeats = tariff.format === "group" ? 5 : 1;
    const id = "slot-" + randomBytes(3).toString("hex");

    db.prepare(`
      INSERT INTO slots (
        id, tariff_id, format, discipline, resort, date_label, time_label,
        period, instructor_name, sector, elevation_m, max_seats, booked_seats,
        level_min, level_max
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      tariffId,
      tariff.format,
      discipline,
      resort,
      dateLabel,
      timeLabel,
      period,
      instructorName,
      sector,
      elevationM,
      maxSeats,
      tariff.minAngle || 5,
      tariff.maxAngle || 55
    );
    return { ok: true, id };
  }

  function listUsers() {
    return db
      .prepare("SELECT * FROM users ORDER BY id ASC")
      .all()
      .map(sanitizeUser);
  }

  function updateUserRole(targetUserId, nextRole, actingAdminId) {
    if (!VALID_ROLES.includes(nextRole)) {
      return { error: "Недопустимая роль" };
    }
    if (Number(targetUserId) === Number(actingAdminId) && nextRole !== "admin") {
      return { error: "Нельзя снять права администратора у самого себя" };
    }
    const res = db
      .prepare("UPDATE users SET role = ? WHERE id = ?")
      .run(nextRole, Number(targetUserId));
    return res.changes === 1
      ? { ok: true }
      : { error: "Пользователь не найден" };
  }

  function getDispatchData() {
    const settings = getSettings();
    const tariffs = getPublishedTariffs();
    const slots = decorateSlots(settings, tariffs);
    const slotMap = Object.fromEntries(slots.map((s) => [s.id, s]));

    const bookings = db
      .prepare(
        "SELECT * FROM bookings ORDER BY created_at DESC, rowid DESC LIMIT 120"
      )
      .all()
      .map((b) => {
        const sl = slotMap[b.slot_id];
        return {
          code: b.code,
          slotId: b.slot_id,
          tariffTitle: sl?.tariffTitle || b.tariff_id,
          resort: b.resort,
          timeLabel: sl ? `${sl.dateLabel} · ${sl.timeLabel}` : b.slot_id,
          format: b.format,
          discipline: b.discipline,
          riderName: b.rider_name,
          phone: b.phone,
          ridersCount: b.riders_count,
          totalKzt: b.total_kzt,
          prepayKzt: b.prepay_kzt,
          skillAngle: b.skill_angle,
          notes: b.notes,
          planSummary: b.plan_summary,
          weatherShifted: Boolean(sl?.weatherShifted),
          status: b.status,
          createdAt: b.created_at,
        };
      });

    return { settings, tariffs, slots, bookings };
  }

  function getAdminAnalytics() {
    const dispatch = getDispatchData();
    const adminTariffs = getAllTariffsForAdmin();
    const users = listUsers();

    // 1. Daily visits & conversions time-series (last 14 days)
    const dailySeries = db
      .prepare(`
        SELECT
          day_key AS day,
          count(*) AS visits,
          sum(converted) AS conversions,
          round(avg(total_seconds)) AS avgSeconds
        FROM visits
        GROUP BY day_key
        ORDER BY day_key ASC
        LIMIT 14
      `)
      .all();

    // 2. Section retention, average dwell time & where users stop/exit!
    const totalVisits = Math.max(
      1,
      db.prepare("SELECT count(*) AS n FROM visits").get().n
    );
    const engRows = db
      .prepare(`
        SELECT
          section,
          count(DISTINCT visit_id) AS reached,
          round(avg(dwell_seconds)) AS avgDwell,
          sum(interactions) AS interactions
        FROM section_engagement
        GROUP BY section
      `)
      .all();
    const exitRows = db
      .prepare(`
        SELECT last_section AS section, count(*) AS exits
        FROM visits
        WHERE converted = 0
        GROUP BY last_section
      `)
      .all();

    const engMap = Object.fromEntries(engRows.map((r) => [r.section, r]));
    const exitMap = Object.fromEntries(exitRows.map((r) => [r.section, r.exits]));

    const sectionLabels = {
      hero: "1. Первый экран (Выбор формата)",
      directions: "2. Направления обучения (5 блоков)",
      prices: "3. Таблица тарифов (45 000 – 240 000 ₸)",
      simulator: "4. Калькулятор склона и AI-подбор",
      schedule: "5. Шахматка свободных окон",
      resorts: "6. Курорты Алматы (4 площадки)",
      faq: "7. Условия оплаты и частые вопросы",
    };

    const sectionAnalytics = VALID_SECTIONS.map((sec) => {
      const e = engMap[sec] || { reached: 0, avgDwell: 0, interactions: 0 };
      const stoppedHere = exitMap[sec] || 0;
      return {
        section: sec,
        label: sectionLabels[sec],
        reached: e.reached,
        reachPct: Math.min(100, Math.round((e.reached / totalVisits) * 100)),
        avgDwellSec: e.avgDwell || 0,
        interactions: e.interactions || 0,
        stoppedHere,
        stopPct: Math.round((stoppedHere / totalVisits) * 100),
      };
    });

    // 3. Sources & devices breakdown
    const sources = db
      .prepare(
        "SELECT source, count(*) AS visits, sum(converted) AS conversions FROM visits GROUP BY source ORDER BY visits DESC"
      )
      .all();
    const devices = db
      .prepare(
        "SELECT device, count(*) AS visits FROM visits GROUP BY device ORDER BY visits DESC"
      )
      .all();

    // 4. Revenue & format split
    const rev = db
      .prepare(`
        SELECT
          count(*) AS activeBookings,
          coalesce(sum(total_kzt), 0) AS totalPipelineKzt,
          coalesce(sum(CASE WHEN status IN ('prepaid_30','on_slope','completed') THEN prepay_kzt ELSE 0 END), 0) AS collectedPrepayKzt,
          coalesce(sum(CASE WHEN status IN ('prepaid_30','on_slope','completed') THEN total_kzt ELSE 0 END), 0) AS confirmedGrossKzt
        FROM bookings
        WHERE status <> 'cancelled'
      `)
      .get();

    const formatSplit = db
      .prepare(`
        SELECT format, discipline, count(*) AS count, sum(total_kzt) AS sumKzt
        FROM bookings
        WHERE status <> 'cancelled'
        GROUP BY format, discipline
      `)
      .all();

    const recentPrompts = db
      .prepare(`
        SELECT meta, discipline, created_at
        FROM events
        WHERE kind = 'advisor_query' AND meta <> ''
        ORDER BY created_at DESC
        LIMIT 8
      `)
      .all();

    return {
      ...dispatch,
      adminTariffs,
      users,
      analytics: {
        totalVisits,
        avgSessionSec:
          db
            .prepare("SELECT round(avg(total_seconds)) AS a FROM visits")
            .get().a || 0,
        revenue: rev,
        dailySeries,
        sectionAnalytics,
        sources,
        devices,
        formatSplit,
        recentPrompts,
      },
    };
  }

  return {
    close() {
      db.close();
    },
    publicState,
    getUserBySession,
    loginUser,
    registerUser,
    logoutSession,
    recordTelemetry,
    createBooking,
    getUserBookings,
    cancelOwnBooking,
    updateBookingStatus,
    updateSettings,
    saveTariffDraft,
    publishTariff,
    createSlot,
    listUsers,
    updateUserRole,
    getDispatchData,
    getAdminAnalytics,
  };
}
