import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  apiRequest,
  buildWhatsAppUrl,
  observeSections,
  sendTelemetry,
} from "./api.js";
import { BrandHeader, MountainLogo } from "./BrandHeader.jsx";
import { TurnSimulator } from "./TurnSimulator.jsx";
import { BookingModal } from "./BookingModal.jsx";
import { FloatingWhatsApp } from "./FloatingWhatsApp.jsx";

export function HomePage({ currentUser, navigate }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");

  const [activeDirectionId, setActiveDirectionId] = useState("svc-private");
  const [discipline, setDiscipline] = useState("all");
  const [formatFilter, setFormatFilter] = useState("all");
  const [resortFilter, setResortFilter] = useState("all");
  const [builderPreset, setBuilderPreset] = useState(null);

  // Booking modal for existing slot
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [modalDefaults, setModalDefaults] = useState({
    riders: 1,
    planSummary: "",
  });

  // Readable Guide article dialog
  const [openGuide, setOpenGuide] = useState(null);
  const guideDialogRef = useRef(null);

  async function loadPublic() {
    try {
      const res = await apiRequest("public");
      setState(res);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadPublic();
  }, []);

  useEffect(() => {
    if (!state) return;
    if (window.location.hash) {
      const targetId = window.location.hash.slice(1);
      setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
      }, 40);
    }
    return observeSections();
  }, [Boolean(state)]);

  useEffect(() => {
    const dlg = guideDialogRef.current;
    if (!dlg) return;
    if (openGuide) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [openGuide]);

  const visibleSlots = useMemo(() => {
    if (!state) return [];
    return state.slots.filter((s) => {
      if (formatFilter !== "all" && s.format !== formatFilter) return false;
      if (discipline !== "all" && s.discipline !== discipline) return false;
      if (resortFilter !== "all" && s.resort !== resortFilter) return false;
      return true;
    });
  }, [state, formatFilter, discipline, resortFilter]);

  if (error) {
    return (
      <div className="center-state">
        <h1>Не удалось загрузить сайт школы</h1>
        <p>{error}</p>
        <button type="button" className="btn btn-yellow" onClick={loadPublic}>
          Повторить
        </button>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="center-state" aria-live="polite">
        Загрузка расписания Almaty Snowboard School…
      </div>
    );
  }

  const { settings, directions, tariffs, resorts, guides, faqs, slots } = state;
  const isStorm = settings.weatherMode === "storm_upper";
  const currentDirection =
    directions.find((d) => d.id === activeDirectionId) || directions[0];

  function openBookingForSlot(slot, opts = {}) {
    if (!slot || slot.remainingSeats <= 0) return;
    setModalDefaults({
      riders: opts.riders || (slot.format === "group" ? 2 : 1),
      planSummary: opts.planSummary || "",
    });
    setSelectedSlot(slot);
    sendTelemetry({
      section: "schedule",
      interacted: true,
      kind: "slot_open",
      discipline: slot.discipline,
      meta: slot.id,
    });
  }

  async function submitBooking(payload) {
    try {
      const res = await apiRequest("bookings", {
        method: "POST",
        body: payload,
      });
      await loadPublic();
      return res;
    } catch (err) {
      return { error: err.message };
    }
  }

  function jumpSchedule(fmt) {
    setFormatFilter(fmt);
    document.getElementById("schedule")?.scrollIntoView({ behavior: "smooth" });
  }

  function jumpCustomBuilder(preset = null, focusTime = false) {
    if (preset && typeof preset === "object" && !preset.nativeEvent) {
      setBuilderPreset({ ...preset, ts: Date.now() });
    }
    const targetId = focusTime ? "step-custom-time" : "simulator";
    document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="page-shell">
      <a href="#simulator" className="skip-to-main">
        Перейти к конструктору занятия
      </a>

      <BrandHeader
        currentUser={currentUser}
        navigate={navigate}
        onOpenBooking={jumpCustomBuilder}
      />

      {isStorm && (
        <div className="weather-alert-bar" role="status">
          <div className="wrap">
            <strong>Сводка по склонам:</strong> из-за ветра {settings.windMs} м/с
            на высоте 3200 м занятия верхнего сектора проводятся на защищённых
            средних трассах 2260–2650 м.
          </div>
        </div>
      )}

      <main>
        {/* 1. HERO */}
        <section
          className="hero-editorial"
          data-track-section="hero"
          aria-labelledby="hero-h1"
        >
          <img
            src="/photos/snowboarder-powder-spray.webp"
            alt="Сноубордист в дуге на заснеженном склоне Заилийского Алатау"
            fetchPriority="high"
            width="1600"
            height="1000"
            className="hero-bg-photo"
          />
          <div className="hero-scrim" aria-hidden="true" />

          <div className="wrap hero-inner-content">
            <h1 id="hero-h1" className="hero-display">
              <span>{settings.heroTitleWhite1}</span>
              <span className="display-cyan">{settings.heroTitleCyan}</span>
              <span>{settings.heroTitleWhite2}</span>
            </h1>

            <div className="hero-credentials">
              <span className="cred-cyan">
                Обучаем с {settings.sinceYear} года
              </span>
              <span className="cred-sep" aria-hidden="true">
                |
              </span>
              <span className="cred-yellow">
                Сертифицированные инструкторы · стаж 10–40 лет
              </span>
            </div>

            <p className="hero-description">{settings.heroLead}</p>

            <div className="hero-lesson-strip">
              <div className="lesson-strip-col border-yellow">
                <div className="strip-head">
                  <strong>Индивидуальные уроки (1-на-1)</strong>
                  <span className="price-accent-yellow">от 45 000 ₸</span>
                </div>
                <p>
                  Сноуборд и горные лыжи: выбирайте готовый слот или назначьте
                  свою дату и удобное время старта (1,5–6 часов).
                </p>
                <button
                  type="button"
                  className="text-cta-yellow"
                  onClick={() =>
                    jumpCustomBuilder(
                      { who: "solo", ridersCount: 1, durationId: "ind-90" },
                      true
                    )
                  }
                >
                  Назначить своё время 1-на-1 →
                </button>
              </div>

              <div className="lesson-strip-col border-cyan">
                <div className="strip-head">
                  <strong>Групповые уроки (2–5 человек)</strong>
                  <span className="price-accent-cyan">40 000 ₸ / чел.</span>
                </div>
                <p>
                  2 часа практики в мини-группе одного уровня — присоединяйтесь
                  к набору или создайте группу под время вашей компании.
                </p>
                <button
                  type="button"
                  className="text-cta-cyan"
                  onClick={() => jumpSchedule("group")}
                >
                  Свободные места в группах →
                </button>
              </div>
            </div>

            <div className="hero-cta-row">
              <a href="#simulator" className="btn btn-yellow">
                Собрать своё занятие
              </a>
              <a href="#schedule" className="btn btn-outline-light">
                Готовое расписание
              </a>
              <span className="hero-resorts-inline">
                Шымбулак · Ак-Булак · Ой-Карагай · Лесная Сказка
              </span>
            </div>
          </div>
        </section>

        {/* 2. DIRECTIONS */}
        <section
          id="directions"
          data-track-section="directions"
          className="editorial-section"
        >
          <div className="wrap">
            <div className="section-heading-row">
              <div>
                <span className="kicker-line">НАПРАВЛЕНИЯ ШКОЛЫ</span>
                <h2>Чему мы обучаем в горах Алматы</h2>
              </div>
              <p className="section-desc">
                Единые прозрачные условия для сноуборда и горных лыж. Защитный
                шлем обязателен на каждом занятии; инструктор бесплатно поможет
                подобрать снаряжение в прокате курорта.
              </p>
            </div>

            <div className="directions-showcase">
              <div
                className="directions-index"
                role="tablist"
                aria-label="Направления обучения"
              >
                {directions.map((dir, index) => (
                  <button
                    key={dir.id}
                    type="button"
                    role="tab"
                    aria-selected={currentDirection.id === dir.id}
                    className={`dir-tab-row ${
                      currentDirection.id === dir.id ? "active" : ""
                    }`}
                    onClick={() => {
                      setActiveDirectionId(dir.id);
                      sendTelemetry({
                        section: "directions",
                        interacted: true,
                        meta: dir.id,
                      });
                    }}
                  >
                    <span className="dir-num">0{index + 1}</span>
                    <div className="dir-tab-copy">
                      <strong>{dir.title}</strong>
                      <span>{dir.priceLabel}</span>
                    </div>
                  </button>
                ))}
              </div>

              <article className="direction-feature" role="tabpanel">
                <div className="direction-photo-frame">
                  <img
                    src={currentDirection.photo}
                    alt={currentDirection.title}
                    loading="lazy"
                    width="820"
                    height="520"
                  />
                </div>
                <div className="direction-detail-body">
                  <div className="direction-meta-line">
                    <span>{currentDirection.meta}</span>
                    <strong className="text-yellow">
                      {currentDirection.priceLabel}
                    </strong>
                  </div>
                  <h3>{currentDirection.title}</h3>
                  <p>{currentDirection.shortDesc}</p>
                  <ul className="editorial-list">
                    {currentDirection.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-cyan"
                      onClick={() => {
                        const preset = {
                          discipline:
                            currentDirection.discipline === "ski"
                              ? "ski"
                              : "snowboard",
                        };
                        if (currentDirection.format === "group") {
                          preset.who = "pair";
                          preset.ridersCount = 2;
                        } else if (currentDirection.format === "kids") {
                          preset.who = "kids";
                          preset.ridersCount = 1;
                        } else if (currentDirection.format === "freeride") {
                          preset.who = "solo";
                          preset.ridersCount = 1;
                          preset.exp = "freeride";
                          preset.durationId = "ind-fullday";
                        } else {
                          preset.who = "solo";
                          preset.ridersCount = 1;
                          preset.durationId = "ind-90";
                        }
                        jumpCustomBuilder(preset, true);
                      }}
                    >
                      Назначить своё время по этому направлению
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        `Здравствуйте! Интересует направление «${currentDirection.title}». Подскажите свободное время.`,
                        settings.whatsappNumber
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline"
                    >
                      Спросить в WhatsApp
                    </a>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3. PRICES (Desktop table + clean mobile stacked cards so 390px never overflows!) */}
        <section
          id="prices"
          data-track-section="prices"
          className="editorial-section border-top-subtle"
        >
          <div className="wrap">
            <div className="section-heading-row">
              <div>
                <span className="kicker-line">АКТУАЛЬНЫЙ ПРАЙС-ЛИСТ СЕЗОНА</span>
                <h2>Стоимость индивидуальных и групповых уроков</h2>
              </div>
              <p className="section-desc">
                Одинаковая стоимость для горных лыж и сноуборда без наценок за
                выходные дни. Бронирование фиксируется предоплатой 30% через
                TipTop Pay, остаток 70% — перед началом урока.
              </p>
            </div>

            <div className="price-table-wrap">
              <table className="tariff-ledger">
                <thead>
                  <tr>
                    <th>Формат занятия</th>
                    <th>Длительность</th>
                    <th>Состав</th>
                    <th>Стоимость</th>
                    <th>Предоплата 30%</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {tariffs.map((t) => {
                    const isGrp = t.format === "group";
                    return (
                      <tr key={t.id}>
                        <td data-label="Формат">
                          <strong>{t.title}</strong>
                          <div className="cell-sub">{t.subtitle}</div>
                        </td>
                        <td data-label="Длительность">{t.durationLabel}</td>
                        <td data-label="Состав">{t.pricingUnit}</td>
                        <td data-label="Стоимость">
                          <strong
                            className={isGrp ? "text-cyan" : "text-yellow"}
                          >
                            {t.priceKzt.toLocaleString("ru-RU")} ₸
                          </strong>
                        </td>
                        <td data-label="Предоплата 30%">
                          {Math.round(t.priceKzt * 0.3).toLocaleString("ru-RU")} ₸
                        </td>
                        <td className="td-right">
                          <button
                            type="button"
                            className="table-action-link"
                            onClick={() => {
                              if (t.format === "group") {
                                jumpCustomBuilder(
                                  { who: "pair", ridersCount: 2 },
                                  true
                                );
                              } else if (t.format === "kids") {
                                jumpCustomBuilder(
                                  { who: "kids", ridersCount: 1 },
                                  true
                                );
                              } else {
                                jumpCustomBuilder(
                                  {
                                    who: "solo",
                                    ridersCount: 1,
                                    durationId: t.id,
                                    startTime:
                                      t.id === "ind-night" ? "19:00" : undefined,
                                  },
                                  true
                                );
                              }
                            }}
                          >
                            Назначить своё время →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="price-footnotes">
              <span>
                Ски-пасс курорта и прокат комплекта оплачиваются отдельно в кассе и
                прокате.
              </span>
              <span>
                Перенести дату или добавить участников после записи можно в личном
                кабинете на сайте.
              </span>
            </div>
          </div>
        </section>

        {/* 4. INTERACTIVE TRIP BUILDER & LIVE SNOW PASS */}
        <TurnSimulator
          currentUser={currentUser}
          navigate={navigate}
          tariffs={tariffs}
          resorts={resorts}
          slots={slots}
          weatherMode={settings.weatherMode}
          builderPreset={builderPreset}
          onBookingCreated={loadPublic}
          onSelectExistingSlot={openBookingForSlot}
        />

        {/* 5. LIVE SCHEDULE WITH RESORT FILTER + CUSTOM TIME SHORTCUT */}
        <section
          id="schedule"
          data-track-section="schedule"
          className="editorial-section"
        >
          <div className="wrap">
            <div className="section-heading-row">
              <div>
                <span className="kicker-line">ОТКРЫТЫЕ ОКНА ШКОЛЫ</span>
                <h2>Готовое расписание групп и инструкторов</h2>
              </div>

              <button
                type="button"
                className="btn btn-yellow"
                onClick={jumpCustomBuilder}
              >
                + Назначить свою дату и время
              </button>
            </div>

            <div className="schedule-filters-stack">
              <div className="segmented-switch" role="group" aria-label="Курорт">
                {["all", "Шымбулак", "Ак-Булак", "Ой-Карагай", "Лесная Сказка"].map(
                  (r) => (
                    <button
                      key={r}
                      type="button"
                      className={resortFilter === r ? "active" : ""}
                      onClick={() => setResortFilter(r)}
                    >
                      {r === "all" ? "Все курорты" : r}
                    </button>
                  )
                )}
              </div>

              <div className="segmented-switch" role="group" aria-label="Формат">
                <button
                  type="button"
                  className={formatFilter === "all" ? "active" : ""}
                  onClick={() => setFormatFilter("all")}
                >
                  Все форматы
                </button>
                <button
                  type="button"
                  className={formatFilter === "individual" ? "active" : ""}
                  onClick={() => setFormatFilter("individual")}
                >
                  Индивидуально
                </button>
                <button
                  type="button"
                  className={formatFilter === "group" ? "active" : ""}
                  onClick={() => setFormatFilter("group")}
                >
                  Группы 2–5 чел.
                </button>
                <button
                  type="button"
                  className={formatFilter === "kids" ? "active" : ""}
                  onClick={() => setFormatFilter("kids")}
                >
                  Дети с 5 лет
                </button>
              </div>

              <div className="segmented-switch" role="group" aria-label="Снаряд">
                <button
                  type="button"
                  className={discipline === "all" ? "active" : ""}
                  onClick={() => setDiscipline("all")}
                >
                  Все снаряды
                </button>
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

            {visibleSlots.length === 0 ? (
              <div className="empty-panel">
                <p>
                  На выбранный фильтр готовых групповых окон нет — создайте заявку
                  на своё удобное время в конструкторе выше!
                </p>
                <div className="row-actions" style={{ justifyContent: "center" }}>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    onClick={jumpCustomBuilder}
                  >
                    Назначить своё время
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setFormatFilter("all");
                      setDiscipline("all");
                      setResortFilter("all");
                    }}
                  >
                    Сбросить фильтры
                  </button>
                </div>
              </div>
            ) : (
              <div className="slots-editorial-grid">
                {visibleSlots.map((slot) => {
                  const isGrp = slot.format === "group";
                  const full = slot.remainingSeats <= 0;
                  return (
                    <article
                      key={slot.id}
                      className={`slot-row-card ${
                        isGrp ? "accent-left-cyan" : "accent-left-yellow"
                      } ${full ? "is-full" : ""}`}
                    >
                      <div className="slot-top-meta">
                        <span className={isGrp ? "text-cyan" : "text-yellow"}>
                          {isGrp
                            ? `МИНИ-ГРУППА · СВОБОДНО ${slot.remainingSeats} ИЗ ${slot.maxSeats}`
                            : slot.format === "kids"
                              ? "ДЕТИ С 5 ЛЕТ · 1,5 Ч"
                              : "ИНДИВИДУАЛЬНО 1-НА-1"}
                        </span>
                        <span>
                          {slot.resort} · {slot.elevationM} м
                        </span>
                      </div>

                      <div className="slot-main-title">
                        <strong>
                          {slot.dateLabel}, {slot.timeLabel}
                        </strong>
                        <span>
                          {slot.discipline === "ski" ? "Горные лыжи" : "Сноуборд"}{" "}
                          · {slot.durationLabel}
                        </span>
                      </div>

                      <p className="slot-inst-name">{slot.instructorName}</p>

                      {isGrp && (
                        <div
                          className="five-seats-bar"
                          aria-label={`Занято ${slot.bookedSeats} из ${slot.maxSeats}`}
                        >
                          {Array.from({ length: slot.maxSeats }, (_, i) => (
                            <span
                              key={i}
                              className={i < slot.bookedSeats ? "taken" : "open"}
                            />
                          ))}
                        </div>
                      )}

                      {slot.weatherShifted && (
                        <p className="storm-note">{slot.shiftNote}</p>
                      )}

                      <div className="slot-bottom-action">
                        <div>
                          <strong>
                            {slot.priceKzt.toLocaleString("ru-RU")} ₸
                          </strong>
                          <small>{slot.pricingUnit}</small>
                        </div>
                        <button
                          type="button"
                          disabled={full}
                          className={`btn ${
                            full
                              ? "btn-disabled"
                              : isGrp
                                ? "btn-cyan"
                                : "btn-yellow"
                          }`}
                          onClick={() => openBookingForSlot(slot)}
                        >
                          {full ? "Мест нет" : "Записаться"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 6. RESORTS + CLICKABLE GUIDES + PARTNER */}
        <section
          id="resorts"
          data-track-section="resorts"
          className="editorial-section alt-bg"
        >
          <div className="wrap">
            <div className="section-heading-row">
              <div>
                <span className="kicker-line">ГЕОГРАФИЯ ЗАНЯТИЙ</span>
                <h2>Четыре горных курорта Алматы</h2>
              </div>
              <p className="section-desc">
                Подбираем площадку под ваш опыт, трафик на канатках и погоду в день
                тренировки.
              </p>
            </div>

            <div className="resorts-grid-4">
              {resorts.map((r) => (
                <article key={r.id} className="resort-card">
                  <div className="resort-img-box">
                    <img
                      src={r.photo}
                      alt={r.name}
                      loading="lazy"
                      width="400"
                      height="260"
                    />
                  </div>
                  <div className="resort-copy">
                    <div className="resort-head">
                      <h3>{r.name}</h3>
                      <span>{r.elevation}</span>
                    </div>
                    <p>{r.desc}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className="guides-and-partner">
              <div className="guides-col">
                <span className="small-caps-label">
                  ПАМЯТКИ ПЕРЕД ВЫЕЗДОМ В ГОРЫ (НАЖМИТЕ, ЧТОБЫ ПРОЧИТАТЬ)
                </span>
                <div className="guides-list">
                  {guides.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className="guide-row guide-clickable"
                      onClick={() => setOpenGuide(g)}
                    >
                      <div>
                        <h4>{g.title}</h4>
                        <p>{g.summary}</p>
                      </div>
                      <span className="guide-time">Читать · {g.readMin} →</span>
                    </button>
                  ))}
                </div>
              </div>

              <aside className="partner-box">
                <span className="small-caps-label">ПАРТНЁР ШКОЛЫ</span>
                <h3>Трансфер и индивидуальные туры по Казахстану</h3>
                <p>
                  Гостям из других городов и стран наше партнёрское агентство{" "}
                  <strong>Almaty Travel</strong> организует встречу в аэропорту,
                  трансфер на курорты и поездки на Чарынский каньон, озёра Кольсай
                  и Каинды.
                </p>
                <a
                  href="https://almaty-travel.onrender.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline"
                >
                  Перейти на Almaty Travel ↗
                </a>
              </aside>
            </div>
          </div>
        </section>

        {/* 7. FAQ & DIRECT CONTACT */}
        <section id="faq" data-track-section="faq" className="editorial-section">
          <div className="wrap faq-contact-grid">
            <div>
              <span className="kicker-line">ЧАСТЫЕ ВОПРОСЫ И ОФЕРТА</span>
              <h2>Условия обучения, оплаты и снаряжения</h2>
              <div className="faq-accordion">
                {faqs.map((item, i) => (
                  <details key={i} open={i === 0}>
                    <summary>{item.q}</summary>
                    <p>{item.a}</p>
                  </details>
                ))}
              </div>
            </div>

            <aside className="direct-contact-card">
              <span className="small-caps-label">ПРЯМАЯ СВЯЗЬ СО ШКОЛОЙ</span>
              <h3>{settings.contactPerson}</h3>
              <p className="muted-text">
                Быстрое согласование вашей даты, точки встречи у канатной дороги и
                расчёт детских и фрирайд-программ в WhatsApp.
              </p>
              <a
                href={`tel:+${settings.whatsappNumber}`}
                className="contact-phone-big"
              >
                {settings.phoneDisplay}
              </a>
              <div className="stack-btns">
                <a
                  href={buildWhatsAppUrl(
                    "Здравствуйте! Пишу с сайта Almaty Snowboard School — хочу записаться на занятие.",
                    settings.whatsappNumber
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-yellow btn-block"
                >
                  Написать в WhatsApp
                </a>
                <a href="#simulator" className="btn btn-outline btn-block">
                  Собрать своё расписание
                </a>
              </div>
            </aside>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="brand-divider-line" aria-hidden="true" />
        <div className="wrap footer-columns">
          <div>
            <div className="brand-link">
              <MountainLogo />
              <span className="brand-wordmark">
                <strong>ALMATY</strong>
                <small>
                  SNOWBOARD SCHOOL<em className="yellow-dot">.</em>
                </small>
              </span>
            </div>
            <p className="footer-legal">{settings.legalEntity}</p>
          </div>

          <div className="footer-nav-col">
            <a href="#directions">Индивидуальные и групповые занятия</a>
            <a href="#prices">Тарифы и предоплата TipTop Pay</a>
            <a href="#simulator">Назначить свою дату и время</a>
          </div>

          <div className="footer-nav-col">
            <a href={`tel:+${settings.whatsappNumber}`}>
              {settings.phoneDisplay} ({settings.contactPerson})
            </a>
            <a
              href="https://almaty-travel.onrender.com/"
              target="_blank"
              rel="noreferrer"
            >
              Трансфер и экскурсии: Almaty Travel ↗
            </a>
            <a
              href={currentUser ? "/account" : "/login"}
              onClick={(e) => {
                e.preventDefault();
                navigate(currentUser ? "/account" : "/login");
              }}
            >
              {currentUser ? "Личный кабинет" : "Вход для учеников и сотрудников"}
            </a>
          </div>
        </div>
        <div className="wrap footer-copy-row">
          <small>© 2005–2026 Almaty Snowboard School · snow-school.kz</small>
        </div>
      </footer>

      {/* Readable Guide Modal */}
      <dialog
        ref={guideDialogRef}
        {...{ closedby: "any" }}
        className="editorial-dialog guide-dialog"
        onClose={() => setOpenGuide(null)}
      >
        {openGuide && (
          <div className="dialog-body">
            <div className="dialog-header">
              <div>
                <span className="kicker-line">
                  ПАМЯТКА УЧЕНИКА · ЧТЕНИЕ {openGuide.readMin}
                </span>
                <h2>{openGuide.title}</h2>
              </div>
              <button
                type="button"
                className="dialog-close"
                onClick={() => setOpenGuide(null)}
                aria-label="Закрыть статью"
              >
                ✕
              </button>
            </div>
            <div className="guide-article-content">
              {(openGuide.sections || []).map((sec) => (
                <div key={sec.heading} className="guide-sec-block">
                  <h3>{sec.heading}</h3>
                  <p>{sec.body}</p>
                </div>
              ))}
            </div>
            <div className="dialog-footer-btns">
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() => {
                  setOpenGuide(null);
                  jumpCustomBuilder();
                }}
              >
                Собрать своё занятие
              </button>
              <a
                href={buildWhatsAppUrl(
                  `Здравствуйте! Прочитал памятку «${openGuide.title}», хочу уточнить вопрос перед выездом.`,
                  settings.whatsappNumber
                )}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline"
              >
                Задать вопрос в WhatsApp
              </a>
            </div>
          </div>
        )}
      </dialog>

      <BookingModal
        slot={selectedSlot}
        currentUser={currentUser}
        navigate={navigate}
        defaultRiders={modalDefaults.riders}
        planSummary={modalDefaults.planSummary}
        onClose={() => setSelectedSlot(null)}
        onBooked={submitBooking}
      />

      <FloatingWhatsApp whatsappNumber={settings.whatsappNumber} />
    </div>
  );
}
