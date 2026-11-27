import React, { useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  formatPhoneInput,
  getVisitId,
  isPhoneComplete,
  sendTelemetry,
} from "./api.js";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function defaultTomorrowIso() {
  const d = new Date(Date.now() + 86400000);
  return d.toISOString().slice(0, 10);
}

const DRAFT_STORAGE_KEY = "snow_builder_draft_v2";

function loadSavedDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const WHO_OPTIONS = [
  { id: "solo", label: "Я один", sub: "Индивидуально 1-на-1", defaultCount: 1 },
  { id: "pair", label: "Вдвоём", sub: "Пара или с другом", defaultCount: 2 },
  { id: "friends", label: "Компания 3–5", sub: "Своя мини-группа", defaultCount: 3 },
  { id: "kids", label: "Ребёнок с 5 лет", sub: "Бережный старт", defaultCount: 1 },
];

const EXP_OPTIONS = [
  {
    id: "beginner",
    title: "Впервые на снегу",
    desc: "С нуля: без страха научиться стоять, скользить и тормозить",
    steps: [
      "00–20 мин · Помощь в прокате, затяжка ботинок, шлем и баланс на пологом выкате",
      "20–70 мин · Безопасное торможение и плавный контроль скорости без падений",
      "70–90+ мин · Первые самостоятельные повороты на учебном склоне",
    ],
  },
  {
    id: "riding",
    title: "Умею тормозить",
    desc: "Хочу уверенно связывать повороты на синих трассах без ловли канта",
    steps: [
      "00–20 мин · Диагностический спуск и снятие зажатости в корпусе и плечах",
      "20–85 мин · Своевременная перекантовка и контроль радиуса дуги на среднем уклоне",
      "85–120 мин · Свободный ритмичный проезд длинной трассы с инструктором",
    ],
  },
  {
    id: "confident",
    title: "Уверенно по трассам",
    desc: "Хочу чистую резаную дугу (карвинг), скорость и крутой рельеф",
    steps: [
      "00–25 мин · Калибровка стойки и загрузки носка на плотном утреннем вельвете",
      "25–90 мин · Высокая закантовка без сброса пятки на красных трассах",
      "90–120+ мин · Темповые спуски и персональные упражнения для раскатки",
    ],
  },
  {
    id: "freeride",
    title: "Вне трасс с гидом",
    desc: "Полный день на целине (обязателен опыт красных/чёрных трасс и лавинный набор)",
    steps: [
      "Брифинг · Проверка лавинных датчиков (бипер, щуп, лопата) и оценка снега",
      "Маршрут · Выход в кулуары и работа в глубоком снегу с контролем линии",
      "Финал · Разбор чтения горного рельефа и безопасного спуска",
    ],
  },
];

const QUICK_TIMES = ["09:00", "10:30", "12:00", "13:30", "15:00", "19:00"];

export function TurnSimulator({
  currentUser,
  navigate,
  tariffs,
  resorts,
  slots,
  weatherMode,
  builderPreset,
  onBookingCreated,
  onSelectExistingSlot,
}) {
  const saved = useMemo(() => loadSavedDraft(), []);

  const [who, setWho] = useState(saved?.who || "solo");
  const [ridersCount, setRidersCount] = useState(saved?.ridersCount || 1);
  const [discipline, setDiscipline] = useState(saved?.discipline || "snowboard");
  const [exp, setExp] = useState(saved?.exp || "beginner");
  const [resortName, setResortName] = useState(saved?.resortName || "Шымбулак");

  const [timeMode, setTimeMode] = useState("custom");
  const [customDate, setCustomDate] = useState(
    saved?.customDate && saved.customDate >= todayIso()
      ? saved.customDate
      : defaultTomorrowIso()
  );
  const [customStartTime, setCustomStartTime] = useState(
    saved?.customStartTime || "10:30"
  );
  const [selectedDurationId, setSelectedDurationId] = useState(
    saved?.selectedDurationId || "ind-90"
  );

  // Inline booking fields inside the Live Snow Pass
  const [riderName, setRiderName] = useState(currentUser?.name || "");
  const [phone, setPhone] = useState(currentUser?.phone || "");
  const [notes, setNotes] = useState(saved?.notes || "");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingErr, setBookingErr] = useState("");
  const [bookedResult, setBookedResult] = useState(null);

  // Gemini AI bar (strictly requires logged-in account!)
  const [aiText, setAiText] = useState(saved?.aiText || "");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiCoachTip, setAiCoachTip] = useState("");
  const [aiCustomSteps, setAiCustomSteps] = useState(null);

  useEffect(() => {
    if (currentUser) {
      setRiderName((prev) => prev || currentUser.name || "");
      setPhone((prev) => prev || currentUser.phone || "");
    }
  }, [currentUser]);

  // Apply preset when user clicks a specific tariff or direction anywhere on the page!
  useEffect(() => {
    if (!builderPreset) return;
    if (builderPreset.who) setWho(builderPreset.who);
    if (builderPreset.ridersCount) setRidersCount(builderPreset.ridersCount);
    if (builderPreset.discipline) setDiscipline(builderPreset.discipline);
    if (builderPreset.exp) setExp(builderPreset.exp);
    if (builderPreset.durationId) setSelectedDurationId(builderPreset.durationId);
    if (builderPreset.startTime) setCustomStartTime(builderPreset.startTime);
    setTimeMode("custom");
    setBookedResult(null);
  }, [builderPreset]);

  // Persist user's assembled custom schedule across login/register redirects!
  useEffect(() => {
    try {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          who,
          ridersCount,
          discipline,
          exp,
          resortName,
          customDate,
          customStartTime,
          selectedDurationId,
          notes,
          aiText,
        })
      );
    } catch {}
  }, [
    who,
    ridersCount,
    discipline,
    exp,
    resortName,
    customDate,
    customStartTime,
    selectedDurationId,
    notes,
    aiText,
  ]);

  const activeResort =
    resorts.find((r) => r.name === resortName) || resorts[0] || {};
  const activeExp = EXP_OPTIONS.find((e) => e.id === exp) || EXP_OPTIONS[0];

  const activeTariff = useMemo(() => {
    const byId = Object.fromEntries(tariffs.map((t) => [t.id, t]));
    if (who === "kids") return byId["kids-90"] || tariffs[0];
    if (exp === "freeride") return byId["ind-fullday"] || tariffs[0];
    if (ridersCount >= 2) return byId["grp-120"] || tariffs[0];
    if (customStartTime >= "18:30" && selectedDurationId !== "ind-night") {
      return byId["ind-night"] || byId[selectedDurationId] || tariffs[0];
    }
    return byId[selectedDurationId] || byId["ind-90"] || tariffs[0];
  }, [tariffs, who, exp, customStartTime, ridersCount, selectedDurationId]);

  const totalKzt = useMemo(() => {
    if (!activeTariff) return 45000;
    if (activeTariff.format === "group") {
      return activeTariff.priceKzt * ridersCount;
    }
    return activeTariff.priceKzt;
  }, [activeTariff, ridersCount]);

  const perPersonKzt = Math.round(totalKzt / Math.max(1, ridersCount));
  const prepayKzt = Math.round(totalKzt * 0.3);
  const savingsKzt =
    ridersCount >= 2 && activeTariff?.format === "group"
      ? 60000 * ridersCount - totalKzt
      : 0;

  const matchingReadySlots = useMemo(() => {
    return slots.filter(
      (s) =>
        s.remainingSeats >= (s.format === "group" ? ridersCount : 1) &&
        s.discipline === discipline &&
        (who === "kids"
          ? s.format === "kids"
          : ridersCount >= 2
            ? s.format === "group"
            : s.format === "individual")
    );
  }, [slots, discipline, who, ridersCount]);

  function selectWho(opt) {
    setWho(opt.id);
    setRidersCount(opt.defaultCount);
    if (opt.id === "solo" && selectedDurationId === "grp-120") {
      setSelectedDurationId("ind-90");
    }
    setBookedResult(null);
    sendTelemetry({
      section: "simulator",
      interacted: true,
      discipline,
      meta: `who:${opt.id}`,
    });
  }

  async function handleSmartFill(e) {
    e.preventDefault();
    setAiError("");
    if (!currentUser) {
      sessionStorage.setItem("snow_return_to", "/#simulator");
      navigate?.("/login");
      return;
    }
    if (!aiText.trim()) {
      setAiError("Напишите коротко ваш запрос — например: «Вдвоём на лыжах завтра в 12:00 на Ак-Булак»");
      return;
    }
    setAiBusy(true);
    try {
      const res = await apiRequest("advisor", {
        method: "POST",
        body: {
          prompt: aiText,
          disciplineHint: discipline,
          visitId: getVisitId(),
        },
      });
      if (res.parsed?.discipline) setDiscipline(res.parsed.discipline);
      if (res.parsed?.resort) setResortName(res.parsed.resort);
      if (res.parsed?.isKids) {
        setWho("kids");
        setRidersCount(1);
      } else if (res.parsed?.ridersCount) {
        const c = res.parsed.ridersCount;
        setRidersCount(c);
        setWho(c === 1 ? "solo" : c === 2 ? "pair" : "friends");
      }
      if (res.parsed?.exp) setExp(res.parsed.exp);
      if (res.parsed?.startTime) {
        setCustomStartTime(res.parsed.startTime.slice(0, 5));
      }
      if (res.parsed?.durationId) setSelectedDurationId(res.parsed.durationId);
      setAiCoachTip(res.recommendation?.coachTip || "");
      setAiCustomSteps(res.recommendation?.steps || null);
      setTimeMode("custom");
      setBookedResult(null);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiBusy(false);
    }
  }

  async function submitCustomPass(e) {
    e.preventDefault();
    setBookingErr("");
    if (!currentUser) {
      sessionStorage.setItem("snow_return_to", "/#simulator");
      navigate?.("/login");
      return;
    }
    if ((riderName || "").trim().length < 2) {
      setBookingErr("Укажите ваше имя (от 2 букв)");
      return;
    }
    if (!isPhoneComplete(phone)) {
      setBookingErr("Введите 10 цифр телефона — например: 707 940 17 55");
      return;
    }
    if (!customDate || customDate < todayIso()) {
      setBookingErr("Выберите сегодняшнюю или будущую дату занятия");
      return;
    }
    if (!customStartTime) {
      setBookingErr("Укажите желаемое время старта");
      return;
    }

    setBookingBusy(true);
    try {
      const resp = await apiRequest("bookings", {
        method: "POST",
        body: {
          isCustomSchedule: true,
          tariffId: activeTariff.id,
          discipline,
          resort: resortName,
          customDate,
          customTime: `${customStartTime} (${activeTariff.durationLabel})`,
          riderName: riderName.trim(),
          phone,
          ridersCount,
          skillLevel: exp,
          notes,
          planSummary: (aiCustomSteps || activeExp.steps).join(" | "),
          visitId: getVisitId(),
        },
      });
      setBookedResult(resp);
      onBookingCreated?.();
    } catch (err) {
      setBookingErr(err.message);
    } finally {
      setBookingBusy(false);
    }
  }

  return (
    <section
      id="simulator"
      data-track-section="simulator"
      className="editorial-section alt-bg"
    >
      <div className="wrap">
        <div className="section-heading-row">
          <div>
            <span className="kicker-line">КОНСТРУКТОР ВЫЕЗДА И СВОЕГО РАСПИСАНИЯ</span>
            <h2>Соберите своё занятие за 4 шага</h2>
          </div>
          <p className="section-desc">
            Не подстраивайтесь под чужие часы: выберите кто едет, ваш опыт, курорт и
            назначьте любую удобную дату и точное время — справа сразу сформируется
            пропуск <strong>Snow Pass</strong> с расчётом на каждого.
          </p>
        </div>

        {/* Gemini AI bar — strictly gated behind account login */}
        <form className="smart-phrase-bar" onSubmit={handleSmartFill}>
          <label htmlFor="smart-phrase-input" className="smart-phrase-label">
            Подбор с Gemini AI:
          </label>
          <input
            id="smart-phrase-input"
            type="text"
            value={aiText}
            onChange={(e) => setAiText(e.target.value)}
            disabled={!currentUser}
            placeholder={
              currentUser
                ? "Напишите своими словами: Нас трое друзей на лыжах завтра к 12:30 на Ак-Булак…"
                : "Войдите в аккаунт ученика, чтобы описать поездку своими словами для Gemini AI"
            }
          />
          {currentUser ? (
            <button type="submit" className="btn btn-outline" disabled={aiBusy}>
              {aiBusy ? "Gemini считает…" : "Заполнить с Gemini AI"}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-cyan"
              onClick={() => {
                sessionStorage.setItem("snow_return_to", "/#simulator");
                navigate?.("/login");
              }}
            >
              Войти для Gemini AI →
            </button>
          )}
        </form>
        {aiError && (
          <div className="error-banner" style={{ marginBottom: "16px" }} role="alert">
            {aiError}
          </div>
        )}

        <div className="builder-layout">
          {/* LEFT: 4 Intuitive Steps */}
          <div className="builder-steps-col">
            {/* STEP 1 */}
            <div className="builder-step-box">
              <div className="step-header-line">
                <span className="step-badge">ШАГ 1</span>
                <h3>Кто выходит на склон?</h3>
              </div>
              <div className="choice-grid-4">
                {WHO_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`choice-tile ${who === opt.id ? "selected" : ""}`}
                    onClick={() => selectWho(opt)}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.sub}</span>
                  </button>
                ))}
              </div>

              {who === "friends" && (
                <div className="sub-count-picker">
                  <span>Точное число участников в вашей мини-группе:</span>
                  <div className="count-pills">
                    {[3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={ridersCount === n ? "active" : ""}
                        onClick={() => setRidersCount(n)}
                      >
                        {n} чел.
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* STEP 2 */}
            <div className="builder-step-box">
              <div className="step-header-between">
                <div className="step-header-line">
                  <span className="step-badge">ШАГ 2</span>
                  <h3>Снаряд и ваш текущий опыт</h3>
                </div>
                <div className="segmented-switch" role="group" aria-label="Снаряд">
                  <button
                    type="button"
                    className={discipline === "snowboard" ? "active" : ""}
                    onClick={() => setDiscipline("snowboard")}
                  >
                    Сноуборд
                  </button>
                  <button
                    type="button"
                    className={discipline === "ski" ? "active" : ""}
                    onClick={() => setDiscipline("ski")}
                  >
                    Горные лыжи
                  </button>
                </div>
              </div>

              <div className="choice-grid-2">
                {EXP_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`choice-tile exp-tile ${
                      exp === item.id ? "selected" : ""
                    }`}
                    onClick={() => {
                      setExp(item.id);
                      setBookedResult(null);
                    }}
                  >
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* STEP 3 */}
            <div className="builder-step-box">
              <div className="step-header-line">
                <span className="step-badge">ШАГ 3</span>
                <h3>Выберите курорт</h3>
              </div>
              <div className="choice-grid-4">
                {resorts.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`choice-tile ${
                      resortName === r.name ? "selected" : ""
                    }`}
                    onClick={() => {
                      setResortName(r.name);
                      setBookedResult(null);
                    }}
                  >
                    <strong>{r.name}</strong>
                    <span>{r.elevation}</span>
                  </button>
                ))}
              </div>
              <p className="meeting-hint">
                Точка встречи: <strong>{activeResort.meetingPoint}</strong>
                {weatherMode === "storm_upper" && resortName === "Шымбулак"
                  ? " · Верхний перевал 3200 м закрыт по ветру, катаемся в защищённой зоне 2260–2650 м."
                  : ""}
              </p>
            </div>

            {/* STEP 4: Custom Date & Any Exact Time */}
            <div className="builder-step-box" id="step-custom-time">
              <div className="step-header-between">
                <div className="step-header-line">
                  <span className="step-badge">ШАГ 4</span>
                  <h3>Назначьте свою дату и время</h3>
                </div>
                <div className="segmented-switch">
                  <button
                    type="button"
                    className={timeMode === "custom" ? "active" : ""}
                    onClick={() => setTimeMode("custom")}
                  >
                    Своя дата и время
                  </button>
                  <button
                    type="button"
                    className={timeMode === "slots" ? "active" : ""}
                    onClick={() => setTimeMode("slots")}
                  >
                    Готовые окна ({matchingReadySlots.length})
                  </button>
                </div>
              </div>

              {timeMode === "custom" ? (
                <div className="custom-schedule-controls">
                  <div className="custom-date-row">
                    <div className="field-row">
                      <label htmlFor="custom-date-picker">Ваша дата выезда</label>
                      <input
                        id="custom-date-picker"
                        type="date"
                        min={todayIso()}
                        value={customDate}
                        onChange={(e) => {
                          setCustomDate(e.target.value);
                          setBookedResult(null);
                        }}
                      />
                    </div>

                    <div className="field-row">
                      <label htmlFor="custom-exact-time">
                        Точное время начала (любое)
                      </label>
                      <input
                        id="custom-exact-time"
                        type="time"
                        min="08:30"
                        max="21:00"
                        value={customStartTime}
                        onChange={(e) => {
                          setCustomStartTime(e.target.value);
                          setBookedResult(null);
                        }}
                      />
                    </div>
                  </div>

                  {ridersCount === 1 && who !== "kids" && exp !== "freeride" && (
                    <div className="field-row">
                      <label htmlFor="custom-dur-picker">
                        Формат и длительность индивидуального урока
                      </label>
                      <select
                        id="custom-dur-picker"
                        value={selectedDurationId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSelectedDurationId(nextId);
                          if (nextId === "ind-night") setCustomStartTime("19:00");
                          setBookedResult(null);
                        }}
                      >
                        <option value="ind-90">1,5 часа — 45 000 ₸</option>
                        <option value="ind-120">2 часа — 60 000 ₸</option>
                        <option value="ind-halfday">
                          Полдня (3 часа) — 120 000 ₸
                        </option>
                        <option value="ind-fullday">
                          Полный день (6 часов) — 240 000 ₸
                        </option>
                        <option value="ind-night">
                          Ночное катание (2 часа, с 19:00) — 80 000 ₸
                        </option>
                      </select>
                    </div>
                  )}

                  <div>
                    <span className="time-sublabel">
                      Или нажмите быстрый час старта:
                    </span>
                    <div className="time-chips-grid">
                      {QUICK_TIMES.map((tm) => (
                        <button
                          key={tm}
                          type="button"
                          className={`time-chip ${
                            customStartTime === tm ? "active" : ""
                          }`}
                          onClick={() => {
                            setCustomStartTime(tm);
                            if (tm === "19:00" && ridersCount === 1 && who === "solo") {
                              setSelectedDurationId("ind-night");
                            }
                            setBookedResult(null);
                          }}
                        >
                          {tm === "19:00" ? "19:00 (Ночь)" : tm}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : matchingReadySlots.length === 0 ? (
                <div className="no-ready-slots">
                  <p>
                    Под эту комбинацию нет открытых групповых слотов — переключитесь
                    на <strong>«Своя дата и время»</strong>, и мы поставим инструктора
                    персонально под вас!
                  </p>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    onClick={() => setTimeMode("custom")}
                  >
                    Назначить своё время
                  </button>
                </div>
              ) : (
                <div className="ready-slots-mini-list">
                  {matchingReadySlots.map((sl) => (
                    <div key={sl.id} className="ready-slot-mini">
                      <div>
                        <strong>
                          {sl.resort} · {sl.dateLabel}, {sl.timeLabel}
                        </strong>
                        <span>
                          {sl.instructorName} ·{" "}
                          {sl.format === "group"
                            ? `свободно ${sl.remainingSeats} из ${sl.maxSeats} мест`
                            : "индивидуально"}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-cyan"
                        onClick={() =>
                          onSelectExistingSlot(sl, {
                            riders: ridersCount,
                            planSummary: (aiCustomSteps || activeExp.steps).join(
                              " | "
                            ),
                          })
                        }
                      >
                        Записаться в это окно
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live Interactive ALMATY SNOW PASS */}
          <aside className="snow-pass-card" aria-label="Ваш собранный пропуск на занятие">
            <div className="pass-header">
              <div>
                <span className="pass-kicker">ALMATY SNOW PASS · СВОЁ РАСПИСАНИЕ</span>
                <h3>{activeTariff?.title}</h3>
              </div>
              <span className="pass-disc-tag">
                {discipline === "ski" ? "ГОРНЫЕ ЛЫЖИ" : "СНОУБОРД"}
              </span>
            </div>

            <div className="pass-route-grid">
              <div>
                <span>Курорт</span>
                <strong>{resortName}</strong>
              </div>
              <div>
                <span>Ваша дата и старт</span>
                <strong className="text-yellow">
                  {customDate} · {customStartTime}
                </strong>
              </div>
              <div>
                <span>Участники</span>
                <strong>{ridersCount} чел.</strong>
              </div>
              <div>
                <span>Уровень</span>
                <strong>{activeExp.title}</strong>
              </div>
            </div>

            <div className="pass-price-hero">
              <div>
                <span>
                  {ridersCount > 1 ? "С каждого участника" : "Стоимость занятия"}
                </span>
                <strong className="pass-big-price">
                  {perPersonKzt.toLocaleString("ru-RU")} ₸
                </strong>
                {ridersCount > 1 && (
                  <small>
                    Всего за {ridersCount} чел.:{" "}
                    <strong>{totalKzt.toLocaleString("ru-RU")} ₸</strong>
                  </small>
                )}
              </div>
              {savingsKzt > 0 && (
                <div className="savings-pill">
                  Выгода {savingsKzt.toLocaleString("ru-RU")} ₸ в группе
                </div>
              )}
            </div>

            <div className="pass-prepay-row">
              <div>
                <span>Предоплата 30% (TipTop Pay)</span>
                <strong className="text-cyan">
                  {prepayKzt.toLocaleString("ru-RU")} ₸
                </strong>
              </div>
              <div>
                <span>Остаток 70% на месте</span>
                <strong>{(totalKzt - prepayKzt).toLocaleString("ru-RU")} ₸</strong>
              </div>
            </div>

            {aiCoachTip && (
              <div className="gemini-tip-box">
                <span className="small-caps-label">СОВЕТ ИНСТРУКТОРА (GEMINI AI)</span>
                <p>{aiCoachTip}</p>
              </div>
            )}

            <div className="pass-timeline">
              <span className="small-caps-label">КАК ПРОЙДЁТ ВАШЕ ЗАНЯТИЕ</span>
              <ul>
                {(aiCustomSteps || activeExp.steps).map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>

            {bookedResult ? (
              <div className="pass-confirmed-box" role="status">
                <strong>
                  Пропуск {bookedResult.booking.code} создан в расписании!
                </strong>
                <p>
                  Запись закреплена за вашим аккаунтом и доступна в личном
                  кабинете. Отправьте карточку в WhatsApp для подтверждения точки
                  встречи:
                </p>
                <a
                  href={bookedResult.whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-yellow btn-block"
                >
                  Отправить пропуск в WhatsApp
                </a>
                <button
                  type="button"
                  className="btn btn-outline btn-block"
                  onClick={() => navigate?.("/account")}
                >
                  Перейти в личный кабинет
                </button>
              </div>
            ) : !currentUser ? (
              <div className="pass-inline-form">
                <p className="muted-text">
                  Ваша дата <strong>{customDate}</strong> и время{" "}
                  <strong>{customStartTime}</strong> сохранены! Войдите или
                  создайте аккаунт ученика, чтобы закрепить пропуск:
                </p>
                <button
                  type="button"
                  className="btn btn-yellow btn-block"
                  onClick={() => {
                    sessionStorage.setItem("snow_return_to", "/#simulator");
                    navigate?.("/login");
                  }}
                >
                  Войти или создать аккаунт для записи →
                </button>
              </div>
            ) : (
              <form className="pass-inline-form" onSubmit={submitCustomPass}>
                <div className="pass-inputs-2">
                  <div>
                    <label htmlFor="pass-name">Ваше имя</label>
                    <input
                      id="pass-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={riderName}
                      onChange={(e) => setRiderName(e.target.value)}
                      placeholder="Арман"
                    />
                  </div>
                  <div>
                    <label htmlFor="pass-phone">Телефон (просто цифры)</label>
                    <input
                      id="pass-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={phone}
                      onChange={(e) =>
                        setPhone(formatPhoneInput(e.target.value, phone))
                      }
                      placeholder="707 940 17 55"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  aria-label="Пожелание к уроку"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Пожелание (например: нужен прокат доски / ботинок)"
                  className="pass-note-input"
                />

                {bookingErr && (
                  <div className="error-banner" role="alert">
                    {bookingErr}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-yellow btn-block"
                  disabled={bookingBusy}
                >
                  {bookingBusy
                    ? "Оформляем пропуск…"
                    : `Записаться на ${customDate} в ${customStartTime}`}
                </button>
              </form>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
