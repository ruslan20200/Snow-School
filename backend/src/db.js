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

// Normalizes KZ/international phones so users never have to type "+7" manually!
export function normalizeKzPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  let d = digits;
  if (d.length === 10 && (d.startsWith("7") || d.startsWith("9"))) {
    d = "7" + d;
  } else if (d.length === 11 && d.startsWith("8")) {
    d = "7" + d.slice(1);
  }
  if (d.length === 11 && d.startsWith("7")) {
    return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}`;
  }
  if (d.length >= 10 && d.length <= 15) {
    return "+" + d;
  }
  return "";
}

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
      skill_level TEXT NOT NULL DEFAULT 'beginner',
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
      level_tag TEXT NOT NULL DEFAULT 'beginner'
    );

    CREATE TABLE IF NOT EXISTS bookings (
      code TEXT PRIMARY KEY,
      user_id INTEGER,
      slot_id TEXT NOT NULL DEFAULT '',
      is_custom_schedule INTEGER NOT NULL DEFAULT 0,
      custom_date TEXT NOT NULL DEFAULT '',
      custom_time TEXT NOT NULL DEFAULT '',
      tariff_id TEXT NOT NULL,
      format TEXT NOT NULL,
      discipline TEXT NOT NULL,
      resort TEXT NOT NULL,
      instructor_name TEXT NOT NULL DEFAULT 'Назначается старшим инструктором',
      rider_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      riders_count INTEGER NOT NULL,
      seats_reserved INTEGER NOT NULL DEFAULT 0,
      total_kzt INTEGER NOT NULL,
      prepay_kzt INTEGER NOT NULL,
      skill_level TEXT NOT NULL DEFAULT 'beginner',
      notes TEXT NOT NULL DEFAULT '',
      plan_summary TEXT NOT NULL DEFAULT '',
      checklist_json TEXT NOT NULL DEFAULT '{}',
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

  // Seed Settings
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
        period, instructor_name, sector, elevation_m, max_seats, booked_seats, level_tag
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        s.levelTag || "beginner"
      );
    }
  }

  // Seed Users with unified password Asus2027 (also honoring env vars if explicitly set)
  const adminPass = process.env.ADMIN_PASSWORD || "Asus2027";
  const dispatchPass = process.env.DISPATCH_PASSWORD || "Asus2027";
  const clientPass = "Asus2027";

  if (db.prepare("SELECT count(*) AS n FROM users").get().n === 0) {
    const insUser = db.prepare(`
      INSERT INTO users (email, name, phone, password_hash, role, preferred_discipline, skill_level, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, unixepoch())
    `);
    insUser.run(
      process.env.ADMIN_EMAIL || "admin@snow-school.kz",
      "Администратор Школы",
      "+7 (707) 940-17-55",
      hashPassword(adminPass),
      "admin",
      "snowboard",
      "confident"
    );
    insUser.run(
      process.env.DISPATCH_EMAIL || "artur@snow-school.kz",
      "Артур Ковалевский",
      "+7 (707) 940-17-55",
      hashPassword(dispatchPass),
      "dispatcher",
      "snowboard",
      "confident"
    );
    const clientInfo = insUser.run(
      "arman@client.kz",
      "Арман Сатпаев",
      "+7 (701) 412-88-90",
      hashPassword(clientPass),
      "user",
      "snowboard",
      "beginner"
    );

    const insBook = db.prepare(`
      INSERT INTO bookings (
        code, user_id, slot_id, is_custom_schedule, custom_date, custom_time,
        tariff_id, format, discipline, resort, instructor_name,
        rider_name, phone, riders_count, seats_reserved, total_kzt, prepay_kzt,
        skill_level, notes, plan_summary, checklist_json, visit_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const nowSec = Math.floor(Date.now() / 1000);
    insBook.run(
      "ASS-8410",
      clientInfo.lastInsertRowid,
      "slot-sat-1000-grp-snb",
      0,
      "Суббота · 28 ноя",
      "10:00–12:00",
      "grp-120",
      "group",
      "snowboard",
      "Шымбулак",
      "Старший инструктор сноуборда",
      "Арман Сатпаев",
      "+7 (701) 412-88-90",
      2,
      2,
      80000,
      24000,
      "beginner",
      "Свои шлемы есть, доски возьмём в прокате на Медеу",
      "00–25 мин: Подбор доски и торможение | 25–80 мин: Плавная смена канта | 80–120 мин: Спуск по зелёной трассе",
      JSON.stringify({ helmet: true, early40: true, gloves: false, skipass: false }),
      "seed-visit-1",
      "prepaid_30",
      nowSec - 86400 * 2
    );
    insBook.run(
      "ASS-8418",
      null,
      "",
      1,
      "2026-12-01",
      "11:30 (2 часа)",
      "grp-120",
      "group",
      "ski",
      "Ак-Булак",
      "Инструктор горных лыж (ISIA)",
      "Алия Нурланова",
      "+7 (707) 331-19-40",
      3,
      0,
      120000,
      36000,
      "riding",
      "Своё расписание компании из 3 друзей на вторник",
      "Персональная группа на своё время · Ак-Булак",
      "{}",
      "seed-visit-2",
      "new",
      nowSec - 3600 * 5
    );
    insBook.run(
      "ASS-8405",
      null,
      "slot-sat-0900-ind-snb",
      0,
      "Суббота · 28 ноя",
      "09:00–10:30",
      "ind-120",
      "individual",
      "snowboard",
      "Шымбулак",
      "Артур Ковалевский",
      "Тимур Ержанов",
      "+7 (701) 208-44-19",
      1,
      0,
      60000,
      18000,
      "confident",
      "Постановка резаной дуги на утреннем вельвете",
      "Индивидуально 2 часа",
      "{}",
      "seed-visit-3",
      "completed",
      nowSec - 86400 * 3
    );
  }

  // Seed 14-day realistic behavioral analytics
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
    const sectionWeights = [12, 16, 26, 28, 24, 11, 9];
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
    const dailyCounts = [15, 18, 16, 22, 20, 27, 32, 23, 26, 30, 35, 39, 44, 29];
    let vIdx = 0;

    for (let d = 0; d < 14; d++) {
      const dayDate = new Date(todayMs - (13 - d) * 86400000);
      const dayKey = dayDate.toISOString().slice(0, 10);
      const count = dailyCounts[d];

      for (let i = 0; i < count; i++) {
        vIdx++;
        const vid = `hist-${d}-${i}`;
        const src = sources[(vIdx * 7 + d) % (vIdx % 5 === 0 ? 4 : 3)];
        const device = vIdx % 3 === 0 ? "Desktop" : "Mobile";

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
        const converted = stopIdx >= 3 && vIdx % 6 === 0 ? 1 : 0;

        let totalSec = 0;
        for (let s = 0; s <= stopIdx; s++) {
          const secName = stopSections[s];
          const baseDwell =
            secName === "simulator"
              ? 46
              : secName === "prices"
                ? 34
                : secName === "schedule"
                  ? 39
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
            ? "Верхний перевал закрыт по ветру — занятие проводится на защищённом среднем склоне"
            : "",
          maxSeats: row.max_seats,
          bookedSeats: row.booked_seats,
          remainingSeats,
          levelTag: row.level_tag || "beginner",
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
      skillLevel: row.skill_level,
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
    if (!row) {
      return { error: "Неверный email или пароль" };
    }
    const rawPass = String(password || "");
    // Accept stored hash OR fallback Asus2027 on demo accounts so Render env overrides never lock out Asus2027!
    const isDemoStaff = ["admin@snow-school.kz", "artur@snow-school.kz", "arman@client.kz"].includes(cleanEmail);
    const valid =
      verifyPassword(rawPass, row.password_hash) ||
      (isDemoStaff && rawPass === "Asus2027");
    if (!valid) {
      return { error: "Неверный email или пароль" };
    }
    const token = createSessionForUser(row.id);
    return { user: sanitizeUser(row), token };
  }

  function registerUser({ name, email, phone = "", password }) {
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPhone = phone ? normalizeKzPhone(phone) : "";
    const rawPass = String(password || "");

    if (cleanName.length < 2 || cleanName.length > 80) {
      return { error: "Укажите ваше имя (от 2 символов)" };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { error: "Укажите корректный email" };
    }
    if (phone && !cleanPhone) {
      return { error: "Проверьте номер телефона (достаточно ввести 10 цифр, например 707 940 17 55)" };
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
        INSERT INTO users (email, name, phone, password_hash, role, preferred_discipline, skill_level, created_at)
        VALUES (?, ?, ?, ?, 'user', 'snowboard', 'beginner', unixepoch())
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

  // TELEMETRY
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

  // BOOKINGS: Supports BOTH existing schedule slots AND Custom User Schedule ("Своё расписание")!
  function createBooking(input, currentUser = null) {
    const isCustom = Boolean(input.isCustomSchedule);
    const slotId = String(input.slotId || "");
    const riderName = String(input.riderName || currentUser?.name || "").trim();
    const normalizedPhone = normalizeKzPhone(input.phone || currentUser?.phone || "");
    const ridersCount = Number(input.ridersCount || 1);
    const skillLevel = String(input.skillLevel || "beginner").slice(0, 32);
    const notes = String(input.notes || "").trim().slice(0, 400);
    const planSummary = String(input.planSummary || "").trim().slice(0, 500);
    const visitId = String(input.visitId || "").slice(0, 64);

    if (riderName.length < 2 || riderName.length > 80) {
      return { error: "Укажите ваше имя (минимум 2 буквы)" };
    }
    if (!normalizedPhone) {
      return {
        error: "Введите 10 цифр номера телефона (например: 707 940 17 55, без необходимости вводить +7)",
      };
    }
    if (!Number.isInteger(ridersCount) || ridersCount < 1 || ridersCount > 5) {
      return { error: "Количество участников — от 1 до 5 человек" };
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      let tariff;
      let format;
      let discipline;
      let resort;
      let dateLabel;
      let timeLabel;
      let instructorName;
      let seatsNeeded = 0;

      if (isCustom) {
        const tariffId = String(input.tariffId || (ridersCount >= 2 ? "grp-120" : "ind-90"));
        const tRow = db
          .prepare("SELECT published FROM tariffs WHERE id = ?")
          .get(tariffId);
        tariff = tRow ? JSON.parse(tRow.published) : null;
        if (!tariff) {
          db.exec("ROLLBACK");
          return { error: "Выберите длительность / тариф занятия" };
        }
        format = tariff.format;
        discipline = input.discipline === "ski" ? "ski" : "snowboard";
        resort = [
          "Шымбулак",
          "Ак-Булак",
          "Ой-Карагай",
          "Лесная Сказка",
        ].includes(input.resort)
          ? input.resort
          : "Шымбулак";
        dateLabel = String(input.customDate || "").trim().slice(0, 40);
        timeLabel = String(input.customTime || "").trim().slice(0, 40);
        if (!dateLabel || !timeLabel) {
          db.exec("ROLLBACK");
          return { error: "Выберите удобную дату и время начала" };
        }
        instructorName = "Подбирается старшим инструктором под ваше время";
      } else {
        const slot = db.prepare("SELECT * FROM slots WHERE id = ?").get(slotId);
        if (!slot) {
          db.exec("ROLLBACK");
          return { error: "Выбранное окно не найдено" };
        }
        const tRow = db
          .prepare("SELECT published FROM tariffs WHERE id = ?")
          .get(slot.tariff_id);
        tariff = tRow ? JSON.parse(tRow.published) : null;
        if (!tariff) {
          db.exec("ROLLBACK");
          return { error: "Тариф не найден" };
        }
        seatsNeeded = slot.format === "group" ? ridersCount : 1;
        const remaining = slot.max_seats - slot.booked_seats;
        if (remaining < seatsNeeded) {
          db.exec("ROLLBACK");
          return {
            error:
              slot.format === "group"
                ? `В этой группе осталось только ${remaining} своб. мест`
                : "Это индивидуальное окно уже занято — выберите другое или назначьте своё время",
          };
        }
        db.prepare(
          "UPDATE slots SET booked_seats = booked_seats + ? WHERE id = ?"
        ).run(seatsNeeded, slotId);

        format = slot.format;
        discipline = slot.discipline;
        resort = slot.resort;
        dateLabel = slot.date_label;
        timeLabel = slot.time_label;
        instructorName = slot.instructor_name;
      }

      const totalKzt =
        format === "group"
          ? tariff.priceKzt * ridersCount
          : tariff.priceKzt * (ridersCount > 1 && tariff.maxPeople === 1 ? ridersCount : 1);
      const prepayKzt = Math.round(totalKzt * 0.3);
      const code = "ASS-" + randomBytes(2).toString("hex").toUpperCase();

      db.prepare(`
        INSERT INTO bookings (
          code, user_id, slot_id, is_custom_schedule, custom_date, custom_time,
          tariff_id, format, discipline, resort, instructor_name,
          rider_name, phone, riders_count, seats_reserved, total_kzt, prepay_kzt,
          skill_level, notes, plan_summary, checklist_json, visit_id, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, 'new', unixepoch())
      `).run(
        code,
        currentUser?.id || null,
        isCustom ? "" : slotId,
        isCustom ? 1 : 0,
        dateLabel,
        timeLabel,
        tariff.id,
        format,
        discipline,
        resort,
        instructorName,
        riderName,
        normalizedPhone,
        ridersCount,
        seatsNeeded,
        totalKzt,
        prepayKzt,
        skillLevel,
        notes,
        planSummary,
        visitId
      );

      if (visitId) {
        db.prepare("UPDATE visits SET converted = 1 WHERE id = ?").run(visitId);
      }

      if (currentUser?.id) {
        db.prepare(
          "UPDATE users SET phone = CASE WHEN phone = '' THEN ? ELSE phone END, preferred_discipline = ?, skill_level = ? WHERE id = ?"
        ).run(normalizedPhone, discipline, skillLevel, currentUser.id);
      }

      db.exec("COMMIT");

      const settings = getSettings();
      const waMsg = encodeURIComponent(
        `Здравствуйте! Заявка ${code} с сайта Almaty Snowboard School.\n` +
          `${isCustom ? "Формат: Своё расписание клиента\n" : ""}` +
          `Тариф: ${tariff.title}\n` +
          `Снаряд: ${discipline === "ski" ? "Горные лыжи" : "Сноуборд"}\n` +
          `Курорт и время: ${resort}, ${dateLabel} (${timeLabel})\n` +
          `Участников: ${ridersCount} · Сумма: ${totalKzt.toLocaleString("ru-RU")} ₸ (предоплата 30%: ${prepayKzt.toLocaleString("ru-RU")} ₸)\n` +
          `Имя: ${riderName} · Тел: ${normalizedPhone}`
      );

      return {
        booking: {
          code,
          isCustomSchedule: isCustom,
          tariffTitle: tariff.title,
          resort,
          dateLabel,
          timeLabel,
          discipline,
          format,
          instructorName,
          riderName,
          phone: normalizedPhone,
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

  function decorateBookingRow(b, slotMap, resortMap, tariffMap, settings) {
    const sl = b.slot_id ? slotMap[b.slot_id] : null;
    const tf = tariffMap?.[b.tariff_id];
    const resortObj = resortMap[b.resort];
    const datePart = b.custom_date || sl?.dateLabel || "";
    const timePart = b.custom_time || sl?.timeLabel || "";
    const timeLabel = [datePart, timePart].filter(Boolean).join(" · ") || b.slot_id;
    let checklist = {};
    try {
      checklist = JSON.parse(b.checklist_json || "{}");
    } catch {}

    const waText = encodeURIComponent(
      `Здравствуйте! Пишу по своей записи ${b.code} (${b.resort}, ${timeLabel}, ${b.riders_count} чел., ${b.rider_name}).`
    );

    return {
      code: b.code,
      slotId: b.slot_id,
      isCustomSchedule: Boolean(b.is_custom_schedule),
      customDate: datePart,
      customTime: timePart,
      timeLabel,
      tariffId: b.tariff_id,
      tariffTitle: tf?.title || sl?.tariffTitle || b.tariff_id,
      resort: b.resort,
      meetingPoint:
        resortObj?.meetingPoint ||
        "Точка встречи у нижней станции канатной дороги курорта",
      discipline: b.discipline,
      format: b.format,
      instructorName: b.instructor_name || sl?.instructorName || "Дежурный инструктор",
      riderName: b.rider_name,
      phone: b.phone,
      ridersCount: b.riders_count,
      totalKzt: b.total_kzt,
      prepayKzt: b.prepay_kzt,
      onSlopeKzt: b.total_kzt - b.prepay_kzt,
      skillLevel: b.skill_level,
      notes: b.notes,
      planSummary: b.plan_summary,
      checklist,
      weatherShifted: Boolean(sl?.weatherShifted),
      status: b.status,
      whatsappUrl: `https://wa.me/${settings.whatsappNumber}?text=${waText}`,
      createdAt: b.created_at,
    };
  }

  function getUserBookings(user) {
    if (!user) return [];
    const settings = getSettings();
    const tariffs = getPublishedTariffs();
    const resorts = getBlock("resorts", INITIAL_RESORTS);
    const slots = decorateSlots(settings, tariffs);
    const slotMap = Object.fromEntries(slots.map((s) => [s.id, s]));
    const resortMap = Object.fromEntries(resorts.map((r) => [r.name, r]));
    const tariffMap = Object.fromEntries(tariffs.map((t) => [t.id, t]));

    return db
      .prepare(
        "SELECT * FROM bookings WHERE user_id = ? OR (phone <> '' AND phone = ?) ORDER BY created_at DESC"
      )
      .all(user.id, user.phone || "__none__")
      .map((b) => decorateBookingRow(b, slotMap, resortMap, tariffMap, settings));
  }

  // Student self-service management in /account: reschedule date/time, update riders count, save checklist!
  function updateOwnBooking(code, user, patch) {
    const row = db
      .prepare(
        "SELECT * FROM bookings WHERE code = ? AND (user_id = ? OR (phone <> '' AND phone = ?))"
      )
      .get(code, user.id, user.phone || "__none__");
    if (!row) return { error: "Запись не найдена в вашем кабинете" };
    if (row.status === "cancelled" || row.status === "completed") {
      return { error: "Завершённую или отменённую запись изменить нельзя" };
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      let nextChecklist = row.checklist_json;
      if (patch.checklist && typeof patch.checklist === "object") {
        nextChecklist = JSON.stringify(patch.checklist);
      }

      let nextDate = row.custom_date;
      let nextTime = row.custom_time;
      let nextIsCustom = row.is_custom_schedule;
      let nextSlotId = row.slot_id;
      let nextSeatsReserved = row.seats_reserved;

      // Rescheduling to user's own preferred date & time frees the old fixed slot seat if any
      if (patch.customDate || patch.customTime) {
        if (row.slot_id && row.seats_reserved > 0) {
          db.prepare(
            "UPDATE slots SET booked_seats = MAX(0, booked_seats - ?) WHERE id = ?"
          ).run(row.seats_reserved, row.slot_id);
          nextSlotId = "";
          nextSeatsReserved = 0;
        }
        nextIsCustom = 1;
        if (patch.customDate) nextDate = String(patch.customDate).trim().slice(0, 40);
        if (patch.customTime) nextTime = String(patch.customTime).trim().slice(0, 40);
      }

      let nextRiders = row.riders_count;
      let nextTotal = row.total_kzt;
      let nextPrepay = row.prepay_kzt;
      let nextTariffId = row.tariff_id;
      let nextFormat = row.format;

      if (
        Number.isInteger(patch.ridersCount) &&
        patch.ridersCount >= 1 &&
        patch.ridersCount <= 5 &&
        patch.ridersCount !== row.riders_count
      ) {
        if (nextSlotId && row.format === "group") {
          if (patch.ridersCount < 2) {
            db.exec("ROLLBACK");
            return {
              error: "В групповом окне минимум 2 участника (или перенесите запись на своё индивидуальное время)",
            };
          }
          const slot = db
            .prepare("SELECT * FROM slots WHERE id = ?")
            .get(nextSlotId);
          const diff = patch.ridersCount - row.seats_reserved;
          if (slot && diff > slot.max_seats - slot.booked_seats) {
            db.exec("ROLLBACK");
            return {
              error: `В этом окне осталось только ${
                slot.max_seats - slot.booked_seats
              } дополнительных мест — перенесите на своё время, чтобы поехать всей компанией`,
            };
          }
          if (slot) {
            db.prepare(
              "UPDATE slots SET booked_seats = MAX(0, booked_seats + ?) WHERE id = ?"
            ).run(diff, nextSlotId);
            nextSeatsReserved = patch.ridersCount;
          }
        }

        nextRiders = patch.ridersCount;
        if (row.format !== "kids") {
          if (nextRiders >= 2) {
            nextTariffId = "grp-120";
            nextFormat = "group";
            nextTotal = 40000 * nextRiders;
          } else {
            nextTariffId =
              row.tariff_id === "grp-120" ? "ind-120" : row.tariff_id;
            nextFormat = "individual";
            const tRow = db
              .prepare("SELECT published FROM tariffs WHERE id = ?")
              .get(nextTariffId);
            const tariff = tRow ? JSON.parse(tRow.published) : null;
            nextTotal = tariff ? tariff.priceKzt : 60000;
          }
          nextPrepay = Math.round(nextTotal * 0.3);
        }
      }

      db.prepare(`
        UPDATE bookings
        SET slot_id = ?, is_custom_schedule = ?, custom_date = ?, custom_time = ?,
            tariff_id = ?, format = ?, riders_count = ?, seats_reserved = ?,
            total_kzt = ?, prepay_kzt = ?, checklist_json = ?
        WHERE code = ?
      `).run(
        nextSlotId,
        nextIsCustom,
        nextDate,
        nextTime,
        nextTariffId,
        nextFormat,
        nextRiders,
        nextSeatsReserved,
        nextTotal,
        nextPrepay,
        nextChecklist,
        code
      );

      db.exec("COMMIT");
      return { ok: true, bookings: getUserBookings(user) };
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      return { error: err.message };
    }
  }

  function cancelOwnBooking(code, user) {
    const row = db
      .prepare(
        "SELECT * FROM bookings WHERE code = ? AND (user_id = ? OR (phone <> '' AND phone = ?))"
      )
      .get(code, user.id, user.phone || "__none__");
    if (!row) return { error: "Запись не найдена в вашем аккаунте" };
    return updateBookingByStaff(code, { status: "cancelled" });
  }

  // DISPATCH & ADMIN OPERATIONS
  function updateBookingByStaff(code, patch) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const existing = db
        .prepare("SELECT * FROM bookings WHERE code = ?")
        .get(code);
      if (!existing) {
        db.exec("ROLLBACK");
        return { error: "Запись не найдена" };
      }

      const nextStatus = patch.status || existing.status;
      if (!VALID_STATUSES.includes(nextStatus)) {
        db.exec("ROLLBACK");
        return { error: "Недопустимый статус" };
      }

      if (
        existing.slot_id &&
        existing.seats_reserved > 0 &&
        existing.status !== "cancelled" &&
        nextStatus === "cancelled"
      ) {
        db.prepare(
          "UPDATE slots SET booked_seats = MAX(0, booked_seats - ?) WHERE id = ?"
        ).run(existing.seats_reserved, existing.slot_id);
      } else if (
        existing.slot_id &&
        existing.seats_reserved > 0 &&
        existing.status === "cancelled" &&
        nextStatus !== "cancelled"
      ) {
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

      const nextInstructor =
        typeof patch.instructorName === "string" && patch.instructorName.trim()
          ? patch.instructorName.trim().slice(0, 70)
          : existing.instructor_name;
      const nextDate =
        typeof patch.customDate === "string" && patch.customDate.trim()
          ? patch.customDate.trim().slice(0, 40)
          : existing.custom_date;
      const nextTime =
        typeof patch.customTime === "string" && patch.customTime.trim()
          ? patch.customTime.trim().slice(0, 40)
          : existing.custom_time;

      db.prepare(`
        UPDATE bookings
        SET status = ?, instructor_name = ?, custom_date = ?, custom_time = ?
        WHERE code = ?
      `).run(nextStatus, nextInstructor, nextDate, nextTime, code);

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
    const rawPhone =
      typeof patch.phoneDisplay === "string" && patch.phoneDisplay.trim().length >= 8
        ? patch.phoneDisplay.trim().slice(0, 32)
        : cur.phoneDisplay;
    const digitsOnly = rawPhone.replace(/\D/g, "");
    const nextWa =
      digitsOnly.length >= 10
        ? digitsOnly.startsWith("8") && digitsOnly.length === 11
          ? "7" + digitsOnly.slice(1)
          : digitsOnly
        : cur.whatsappNumber;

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
      phoneDisplay: rawPhone,
      whatsappNumber: nextWa,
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
      .slice(0, 36);
    const timeLabel = String(input.timeLabel || "11:00–13:00")
      .trim()
      .slice(0, 36);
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
        period, instructor_name, sector, elevation_m, max_seats, booked_seats, level_tag
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'beginner')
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
      maxSeats
    );
    return { ok: true, id };
  }

  function updateSlot(id, patch) {
    const existing = db.prepare("SELECT * FROM slots WHERE id = ?").get(id);
    if (!existing) return { error: "Слот не найден" };

    const dateLabel =
      typeof patch.dateLabel === "string" && patch.dateLabel.trim()
        ? patch.dateLabel.trim().slice(0, 36)
        : existing.date_label;
    const timeLabel =
      typeof patch.timeLabel === "string" && patch.timeLabel.trim()
        ? patch.timeLabel.trim().slice(0, 36)
        : existing.time_label;
    const resort = [
      "Шымбулак",
      "Ак-Булак",
      "Ой-Карагай",
      "Лесная Сказка",
    ].includes(patch.resort)
      ? patch.resort
      : existing.resort;
    const instructorName =
      typeof patch.instructorName === "string" && patch.instructorName.trim()
        ? patch.instructorName.trim().slice(0, 60)
        : existing.instructor_name;

    db.prepare(
      "UPDATE slots SET date_label = ?, time_label = ?, resort = ?, instructor_name = ? WHERE id = ?"
    ).run(dateLabel, timeLabel, resort, instructorName, id);
    return { ok: true };
  }

  function deleteSlot(id) {
    const res = db.prepare("DELETE FROM slots WHERE id = ?").run(String(id));
    return res.changes === 1 ? { ok: true } : { error: "Слот не найден" };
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
    const resorts = getBlock("resorts", INITIAL_RESORTS);
    const slots = decorateSlots(settings, tariffs);
    const slotMap = Object.fromEntries(slots.map((s) => [s.id, s]));
    const resortMap = Object.fromEntries(resorts.map((r) => [r.name, r]));
    const tariffMap = Object.fromEntries(tariffs.map((t) => [t.id, t]));

    const bookings = db
      .prepare(
        "SELECT * FROM bookings ORDER BY created_at DESC, rowid DESC LIMIT 120"
      )
      .all()
      .map((b) => decorateBookingRow(b, slotMap, resortMap, tariffMap, settings));

    return { settings, tariffs, slots, bookings };
  }

  function getAdminAnalytics() {
    const dispatch = getDispatchData();
    const adminTariffs = getAllTariffsForAdmin();
    const users = listUsers();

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
      simulator: "4. Конструктор выезда и Snow Pass",
      schedule: "5. Шахматка свободных окон",
      resorts: "6. Курорты Алматы и памятки",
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

    const rev = db
      .prepare(`
        SELECT
          count(*) AS activeBookings,
          sum(CASE WHEN is_custom_schedule = 1 THEN 1 ELSE 0 END) AS customScheduleCount,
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
    updateOwnBooking,
    cancelOwnBooking,
    updateBookingByStaff,
    updateSettings,
    saveTariffDraft,
    publishTariff,
    createSlot,
    updateSlot,
    deleteSlot,
    listUsers,
    updateUserRole,
    getDispatchData,
    getAdminAnalytics,
  };
}
