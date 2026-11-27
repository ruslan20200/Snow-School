const GEMINI_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
];

function parseBudget(text) {
  const lower = text.toLowerCase();
  const kMatch = lower.match(/(\d{2,3})\s*(?:к|k|тыс)/i);
  if (kMatch) return Number(kMatch[1]) * 1000;
  const fullMatch = lower.match(/(\d{2,3})[\s\u00a0](\d{3})/);
  if (fullMatch) return Number(fullMatch[1] + fullMatch[2]);
  const plain = lower.match(/\b(\d{5,6})\b/);
  if (plain) return Number(plain[1]);
  return null;
}

function parseRiders(text) {
  const lower = text.toLowerCase();
  if (/(впятером|пятеро|5\s*чел)/.test(lower)) return 5;
  if (/(вчетвером|четверо|4\s*чел|четыре\s*чел)/.test(lower)) return 4;
  if (/(втроем|втроём|трое|3\s*чел|три\s*друг)/.test(lower)) return 3;
  if (
    /(вдвоем|вдвоём|двое|с\s+девушкой|с\s+другом|с\s+женой|с\s+мужем|пара|2\s*чел|два\s*чел)/.test(
      lower
    )
  ) {
    return 2;
  }
  const num = lower.match(/(\d)\s*(?:чел|райдер|ученик|друг|гост)/);
  if (num) return Math.min(5, Math.max(1, Number(num[1])));
  return 1;
}

function parseDiscipline(text, fallback = "snowboard") {
  const lower = text.toLowerCase();
  if (/(лыж|палк|плуг|\bski\b)/.test(lower)) return "ski";
  if (/(сноуборд|борд|доск|кант|перекантов|\bsnowboard\b)/.test(lower)) {
    return "snowboard";
  }
  return fallback === "ski" ? "ski" : "snowboard";
}

function parseResort(text) {
  const lower = text.toLowerCase();
  if (/ак[-\s]?булак/.test(lower)) return "Ак-Булак";
  if (/ой[-\s]?карагай/.test(lower)) return "Ой-Карагай";
  if (/лесн/.test(lower)) return "Лесная Сказка";
  return "Шымбулак";
}

function parseProfile(text, angleHint) {
  const lower = text.toLowerCase();
  const isKids = /(ребен|ребён|дет|сын|доч|\b[5-9]\s*лет|\b1[0-2]\s*лет)/.test(
    lower
  );
  const isNight = /(ночн|вечер|19:|после\s*работ)/.test(lower);
  const isHalfDay = /(полдн|3\s*час)/.test(lower);
  const isFullDay = /(полный\s*ден|весь\s*ден|6\s*час|фрирайд|вне\s*трасс|целин)/.test(
    lower
  );

  if (/(фрирайд|вне\s*трасс|целин|космостанц|кулуар)/.test(lower)) {
    return {
      exp: "freeride",
      angle: 52,
      levelLabel: "Опытный (красные и чёрные трассы)",
      isKids: false,
      isNight: false,
      isHalfDay: false,
      isFullDay: true,
      isFreeride: true,
    };
  }
  if (/(карвинг|резан|красн|скорост|уверенн)/.test(lower)) {
    return {
      exp: "confident",
      angle: 44,
      levelLabel: "Уверенно по трассам",
      isKids,
      isNight,
      isHalfDay,
      isFullDay,
      isFreeride: false,
    };
  }
  if (/(тормоз|сини|2-й\s*раз|второй\s*раз|поворач)/.test(lower)) {
    return {
      exp: "riding",
      angle: 26,
      levelLabel: "Продолжающий (связка поворотов)",
      isKids,
      isNight,
      isHalfDay,
      isFullDay,
      isFreeride: false,
    };
  }
  return {
    exp: "beginner",
    angle: Number.isFinite(angleHint) ? angleHint : 12,
    levelLabel: "Новичок (первый выход на снег)",
    isKids,
    isNight,
    isHalfDay,
    isFullDay,
    isFreeride: false,
  };
}

async function queryGeminiCoach(prompt, apiKey) {
  if (!apiKey || !prompt) return null;

  const systemInstruction = `Ты — старший инструктор школы сноуборда и горных лыж Almaty Snowboard School (работает с 2005 года на курортах Шымбулак, Ак-Булак, Ой-Карагай, Лесная Сказка).
Тарифы школы:
- Индивидуально 1,5 ч: 45 000 ₸ (ind-90)
- Индивидуально 2 ч: 60 000 ₸ (ind-120)
- Полдня 3 ч: 120 000 ₸ (ind-halfday)
- Полный день / Фрирайд 6 ч: 240 000 ₸ (ind-fullday)
- Ночное 2 ч (19:00): 80 000 ₸ (ind-night)
- Группа 2–5 человек (2 ч): 40 000 ₸ с человека (grp-120)
- Дети с 5 лет (1,5 ч): 45 000 ₸ (kids-90)

Разбери запрос гостя и верни СТРОГО JSON без markdown-обёртки со следующими полями:
{
  "discipline": "snowboard" | "ski",
  "ridersCount": число от 1 до 5,
  "isKids": boolean,
  "exp": "beginner" | "riding" | "confident" | "freeride",
  "resort": "Шымбулак" | "Ак-Булак" | "Ой-Карагай" | "Лесная Сказка",
  "startTime": "09:00" | "10:30" | "12:00" | "13:30" | "15:00" | "19:00 (Ночное)",
  "durationId": "ind-90" | "ind-120" | "ind-halfday" | "ind-fullday" | "ind-night",
  "coachTip": "Короткий живой персональный совет от инструктора по их запросу (1–2 предложения, человеческим русским языком, без воды)",
  "steps": ["Шаг 1 с таймингом", "Шаг 2 с таймингом", "Шаг 3 с таймингом"]
}`;

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 450,
      responseMimeType: "application/json",
    },
  });

  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const rawText =
        json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (!rawText) continue;
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === "object") {
        return { ...parsed, modelUsed: model };
      }
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function runLessonAdvisor({
  prompt = "",
  disciplineHint,
  angleHint,
  publicState,
}) {
  const cleanPrompt = String(prompt || "").trim().slice(0, 600);
  const apiKey = process.env.GEMINI_API_KEY || "";
  const gemini = await queryGeminiCoach(cleanPrompt, apiKey);

  const discipline =
    gemini?.discipline === "ski" || gemini?.discipline === "snowboard"
      ? gemini.discipline
      : parseDiscipline(cleanPrompt, disciplineHint);

  const ridersCount =
    Number.isInteger(gemini?.ridersCount) &&
    gemini.ridersCount >= 1 &&
    gemini.ridersCount <= 5
      ? gemini.ridersCount
      : parseRiders(cleanPrompt);

  const resort = [
    "Шымбулак",
    "Ак-Булак",
    "Ой-Карагай",
    "Лесная Сказка",
  ].includes(gemini?.resort)
    ? gemini.resort
    : parseResort(cleanPrompt);

  const fallbackProfile = parseProfile(cleanPrompt, angleHint);
  const exp = ["beginner", "riding", "confident", "freeride"].includes(
    gemini?.exp
  )
    ? gemini.exp
    : fallbackProfile.exp;
  const isKids =
    typeof gemini?.isKids === "boolean" ? gemini.isKids : fallbackProfile.isKids;
  const budgetKzt = parseBudget(cleanPrompt);

  const { tariffs } = publicState;
  const byId = Object.fromEntries(tariffs.map((t) => [t.id, t]));

  let chosenTariff = byId["ind-90"];
  if (isKids) chosenTariff = byId["kids-90"] || byId["ind-90"];
  else if (exp === "freeride") chosenTariff = byId["ind-fullday"] || byId["ind-halfday"];
  else if (ridersCount >= 2) chosenTariff = byId["grp-120"];
  else if (gemini?.durationId && byId[gemini.durationId]) {
    chosenTariff = byId[gemini.durationId];
  } else if (fallbackProfile.isNight) chosenTariff = byId["ind-night"];
  else if (fallbackProfile.isFullDay) chosenTariff = byId["ind-fullday"];
  else if (fallbackProfile.isHalfDay || exp === "confident") chosenTariff = byId["ind-120"];

  const totalKzt =
    chosenTariff.format === "group"
      ? chosenTariff.priceKzt * ridersCount
      : chosenTariff.priceKzt;

  const validTimes = [
    "09:00",
    "10:30",
    "12:00",
    "13:30",
    "15:00",
    "19:00 (Ночное)",
  ];
  const startTime = validTimes.includes(gemini?.startTime)
    ? gemini.startTime
    : fallbackProfile.isNight
      ? "19:00 (Ночное)"
      : "10:30";

  return {
    aiPowered: Boolean(gemini),
    modelUsed: gemini?.modelUsed || "local-fallback",
    parsed: {
      discipline,
      disciplineLabel: discipline === "ski" ? "Горные лыжи" : "Сноуборд",
      ridersCount,
      isKids,
      exp,
      resort,
      startTime,
      durationId: chosenTariff.id,
      budgetKzt,
      angle: exp === "confident" || exp === "freeride" ? 48 : exp === "riding" ? 26 : 12,
    },
    recommendation: {
      format: chosenTariff.format,
      headline: chosenTariff.title,
      coachTip:
        gemini?.coachTip ||
        (ridersCount >= 2
          ? `Для компании из ${ridersCount} человек выгоднее закрытая мини-группа (40 000 ₸/чел. за 2 часа). Приезжайте за 40 минут до старта, чтобы спокойно подобрать ботинки и шлем.`
          : `Индивидуальный формат позволит идти строго в вашем темпе без ожидания группы. Шлем обязателен, инструктор поможет с прокатом.`),
      steps:
        Array.isArray(gemini?.steps) && gemini.steps.length === 3
          ? gemini.steps
          : null,
      totalKzt,
      prepay30Kzt: Math.round(totalKzt * 0.3),
      onSlope70Kzt: totalKzt - Math.round(totalKzt * 0.3),
    },
  };
}
