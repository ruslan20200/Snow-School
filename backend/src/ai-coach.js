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
  if (/(вдвоем|вдвоём|двое|с\s+девушкой|с\s+другом|с\s+женой|с\s+мужем|пара|2\s*чел|два\s*чел)/.test(lower)) {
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
  const isKids = /(ребен|ребён|дет|сын|доч|\b[5-9]\s*лет|\b1[0-2]\s*лет)/.test(lower);
  const isNight = /(ночн|вечер|19:|после\s*работ)/.test(lower);
  const isHalfDay = /(полдн|3\s*час)/.test(lower);
  const isFullDay = /(полный\s*ден|весь\s*ден|6\s*час|фрирайд|вне\s*трасс|целин)/.test(lower);

  if (/(фрирайд|вне\s*трасс|целин|космостанц|кулуар)/.test(lower)) {
    return {
      angle: 52,
      levelLabel: "Опытный (красные и чёрные трассы)",
      isKids: false,
      isNight: false,
      isHalfDay: false,
      isFullDay: true,
      isFreeride: true,
      fear: false,
    };
  }
  if (/(карвинг|резан|красн|скорост|дуг)/.test(lower)) {
    return {
      angle: 44,
      levelLabel: "Продолжающий / карвинг",
      isKids,
      isNight,
      isHalfDay,
      isFullDay,
      isFreeride: false,
      fear: false,
    };
  }
  if (/(первый\s*раз|с\s*нуля|ни\s*разу|новичок|боюсь|боимся|страх)/.test(lower)) {
    return {
      angle: 12,
      levelLabel: "Новичок (первый выход на снег)",
      isKids,
      isNight,
      isHalfDay,
      isFullDay,
      isFreeride: false,
      fear: /(боюсь|боимся|страх)/.test(lower),
    };
  }
  const angle = Number.isFinite(angleHint)
    ? Math.max(5, Math.min(60, Math.round(angleHint)))
    : 24;
  return {
    angle,
    levelLabel: angle < 20 ? "Новичок" : angle < 42 ? "Продолжающий" : "Опытный",
    isKids,
    isNight,
    isHalfDay,
    isFullDay,
    isFreeride: false,
    fear: angle < 16,
  };
}

function buildPlan({ discipline, angle, isKids, isFreeride, durationMin, weatherMode }) {
  const isSki = discipline === "ski";
  if (isFreeride) {
    return [
      {
        window: "Брифинг · 30 мин",
        title: "Проверка биперов, щупов, лопат и оценка снежного пакета",
        detail:
          weatherMode === "storm_upper"
            ? "Верхний гребень закрыт по ветру — гид выводит группу в защищённые лесные кулуары ниже 2700 м."
            : "Тест на поиск датчика и разбор безопасных точек сбора на маршруте.",
      },
      {
        window: "Основной блок · 3,5 ч",
        title: "Линии по целине и контроль скорости в переменном снегу",
        detail: "Выбор линии спуска по рельефу, работа с разгрузкой и дистанцией между участниками.",
      },
      {
        window: "Финал · 1 ч",
        title: "Контрольный спуск и разбор чтения рельефа",
        detail: "Итоги дня и рекомендации по снаряжению.",
      },
    ];
  }
  if (isKids) {
    return [
      {
        window: "00–20 мин",
        title: "Привыкание к ботинкам и шлему на пологом выкате",
        detail: "Игровые упражнения на равновесие без страха и спешки.",
      },
      {
        window: "20–65 мин",
        title: isSki ? "Контролируемое скольжение и плавная остановка" : "Скольжение на канте с поддержкой инструктора",
        detail: "Учебный склон с траволатором: учимся сами тормозить в заданной точке.",
      },
      {
        window: "65–90 мин",
        title: "Первые самостоятельные повороты и передача родителям",
        detail: "Закрепляем навык до наступления усталости ребёнка.",
      },
    ];
  }
  const endMin = durationMin || 120;
  const midMin = Math.round(endMin * 0.65);
  return [
    {
      window: "00–25 мин",
      title:
        angle < 22
          ? "Подбор снаряжения в прокате, стойка и торможение"
          : "Диагностический проезд и коррекция положения корпуса",
      detail:
        angle < 22
          ? "Инструктор проверяет затяжку ботинок, углы креплений и шлем, затем отрабатываем остановку на учебном уклоне."
          : isSki
            ? "Убираем завал корпуса назад и выравниваем загрузку внешней лыжи."
            : "Убираем сброс задней ноги и ранний разворот плеч перед входом в дугу.",
    },
    {
      window: `25–${midMin} мин`,
      title: isSki
        ? "Связанные параллельные повороты по трассе"
        : "Чистая смена канта без «ловли канта»",
      detail:
        angle < 22
          ? "Плавный контроль радиуса и скорости на зелёной/синей трассе."
          : "Прогрессивная закантовка до " + angle + "° на подготовленном вельвете.",
    },
    {
      window: `${midMin}–${endMin} мин`,
      title: "Раскатка по длинному склону и план самостоятельных спусков",
      detail: "Закрепление ритма в реальном потоке курорта с обратной связью после каждого отрезка.",
    },
  ];
}

export function runLessonAdvisor({ prompt = "", disciplineHint, angleHint, publicState }) {
  const cleanPrompt = String(prompt || "").trim().slice(0, 600);
  const discipline = parseDiscipline(cleanPrompt, disciplineHint);
  const ridersCount = parseRiders(cleanPrompt);
  const resort = parseResort(cleanPrompt);
  const budgetKzt = parseBudget(cleanPrompt);
  const profile = parseProfile(cleanPrompt, angleHint);

  const { tariffs, slots, settings } = publicState;
  const byId = Object.fromEntries(tariffs.map((t) => [t.id, t]));

  // Calculate exact snow-school.kz tariff options
  let chosenIndTariff = byId["ind-90"];
  if (profile.isKids) chosenIndTariff = byId["kids-90"] || byId["ind-90"];
  else if (profile.isNight) chosenIndTariff = byId["ind-night"] || byId["ind-120"];
  else if (profile.isFullDay) chosenIndTariff = byId["ind-fullday"] || byId["ind-halfday"];
  else if (profile.isHalfDay || profile.angle >= 42) chosenIndTariff = byId["ind-120"];
  else if (budgetKzt && budgetKzt >= 60000 && ridersCount === 1) chosenIndTariff = byId["ind-120"];

  const grpTariff = byId["grp-120"];
  const indTotal = chosenIndTariff.priceKzt * (ridersCount > 1 && chosenIndTariff.maxPeople === 1 ? ridersCount : 1);
  const grpTotal = grpTariff.priceKzt * Math.max(2, ridersCount);

  let recommendedFormat = "individual";
  let headline = "";
  let explanation = "";
  let totalKzt = chosenIndTariff.priceKzt;

  if (ridersCount >= 2 && ridersCount <= 5 && !profile.isKids && !profile.isNight) {
    recommendedFormat = "group";
    totalKzt = grpTariff.priceKzt * ridersCount;
    headline = `Групповой урок для вашей компании (${ridersCount} чел., 2 часа)`;
    explanation = `По правилам Almaty Snowboard School группа от 2 до 5 человек стоит 40 000 ₸ с участника за 2 часа (итого ${totalKzt.toLocaleString("ru-RU")} ₸ против ${(60000 * ridersCount).toLocaleString("ru-RU")} ₸ за отдельные двухчасовые уроки). Предоплата 30% по счёту TipTop Pay — ${Math.round(totalKzt * 0.3).toLocaleString("ru-RU")} ₸.`;
  } else if (profile.isKids) {
    recommendedFormat = "kids";
    totalKzt = chosenIndTariff.priceKzt;
    headline = "Детская тренировка 1,5 часа (с 5 лет)";
    explanation = `Для ребёнка оптимален формат 1,5 часа на пологом учебном склоне (${totalKzt.toLocaleString("ru-RU")} ₸). Обязателен защитный шлем; инструктор поможет подобрать комплект в прокате.`;
  } else {
    recommendedFormat = "individual";
    totalKzt = chosenIndTariff.priceKzt;
    headline = `${chosenIndTariff.title} (${discipline === "ski" ? "горные лыжи" : "сноуборд"})`;
    explanation = `Индивидуальное занятие 1-на-1 за ${totalKzt.toLocaleString("ru-RU")} ₸: предоплата 30% (${Math.round(totalKzt * 0.3).toLocaleString("ru-RU")} ₸ через TipTop Pay), остаток ${Math.round(totalKzt * 0.7).toLocaleString("ru-RU")} ₸ оплачивается на месте перед стартом.`;
  }

  const matchingSlot =
    slots.find(
      (s) =>
        s.discipline === discipline &&
        (recommendedFormat === "group"
          ? s.format === "group" && s.remainingSeats >= ridersCount
          : s.format === recommendedFormat && s.remainingSeats >= 1)
    ) ||
    slots.find((s) => s.discipline === discipline && s.remainingSeats > 0) ||
    slots[0];

  const plan = buildPlan({
    discipline,
    angle: profile.angle,
    isKids: profile.isKids,
    isFreeride: profile.isFreeride,
    durationMin: recommendedFormat === "group" ? 120 : chosenIndTariff.durationMin,
    weatherMode: settings.weatherMode,
  });

  return {
    parsed: {
      discipline,
      disciplineLabel: discipline === "ski" ? "Горные лыжи" : "Сноуборд",
      ridersCount,
      resort,
      angle: profile.angle,
      levelLabel: profile.levelLabel,
      budgetKzt,
    },
    recommendation: {
      format: recommendedFormat,
      headline,
      explanation,
      totalKzt,
      prepay30Kzt: Math.round(totalKzt * 0.3),
      onSlope70Kzt: totalKzt - Math.round(totalKzt * 0.3),
    },
    comparison: {
      individual90: {
        label: "Индивидуально · 1,5 часа",
        priceKzt: 45000,
        note: "1 ученик · персональный темп",
      },
      individual120: {
        label: "Индивидуально · 2 часа",
        priceKzt: 60000,
        note: "1 ученик · длинные трассы",
      },
      group120: {
        label: `Группа 2–5 чел. · 2 часа`,
        priceKzt: 40000 * Math.max(2, ridersCount),
        perPersonKzt: 40000,
        note: `40 000 ₸ × ${Math.max(2, ridersCount)} чел.`,
      },
    },
    plan,
    recommendedSlotId: matchingSlot?.id || null,
  };
}
