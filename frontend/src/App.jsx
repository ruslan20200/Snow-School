import React, { useEffect, useMemo, useState } from "react";
import { apiRequest, observeSections, sendTelemetry } from "./api.js";
import { BrandHeader, MountainLogo } from "./BrandHeader.jsx";
import { TurnSimulator } from "./TurnSimulator.jsx";
import { BookingModal } from "./BookingModal.jsx";

export function HomePage({ currentUser, navigate }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");

  // Interactive filters
  const [activeDirectionId, setActiveDirectionId] = useState("svc-private");
  const [discipline, setDiscipline] = useState("snowboard");
  const [formatFilter, setFormatFilter] = useState("all");
  const [angle, setAngle] = useState(22);
  const [filterByAngle, setFilterByAngle] = useState(false);

  // Modal booking
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [modalDefaults, setModalDefaults] = useState({
    riders: 1,
    planSummary: "",
  });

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
    return observeSections();
  }, [Boolean(state)]);

  const visibleSlots = useMemo(() => {
    if (!state) return [];
    return state.slots.filter((s) => {
      if (formatFilter !== "all" && s.format !== formatFilter) return false;
      if (discipline !== "all" && s.discipline !== discipline) return false;
      if (
        filterByAngle &&
        !(angle >= s.levelMin - 5 && angle <= s.levelMax + 5)
      ) {
        return false;
      }
      return true;
    });
  }, [state, formatFilter, discipline, filterByAngle, angle]);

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
    setFilterByAngle(false);
    document.getElementById("schedule")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="page-shell">
      <a href="#schedule" className="skip-to-main">
        Перейти к расписанию и записи
      </a>

      <BrandHeader
        currentUser={currentUser}
        navigate={navigate}
        onOpenBooking={() =>
          document
            .getElementById("schedule")
            ?.scrollIntoView({ behavior: "smooth" })
        }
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
        {/* 1. HERO — Full-bleed authentic snow-school.kz visual + immediate Individual & Group clarity */}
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

            {/* Immediate Individual vs Group architectural split */}
            <div className="hero-lesson-strip">
              <div className="lesson-strip-col border-yellow">
                <div className="strip-head">
                  <strong>Индивидуальные уроки (1-на-1)</strong>
                  <span className="price-accent-yellow">от 45 000 ₸</span>
                </div>
                <p>
                  Сноуборд и горные лыжи: 1,5 часа (45 000 ₸), 2 часа (60 000 ₸),
                  полдня 3 ч, полный день 6 ч и вечернее катание.
                </p>
                <button
                  type="button"
                  className="text-cta-yellow"
                  onClick={() => jumpSchedule("individual")}
                >
                  Смотреть индивидуальные окна →
                </button>
              </div>

              <div className="lesson-strip-col border-cyan">
                <div className="strip-head">
                  <strong>Групповые уроки (2–5 человек)</strong>
                  <span className="price-accent-cyan">40 000 ₸ / чел.</span>
                </div>
                <p>
                  2 часа практики в мини-группе одного уровня — со своей компанией
                  друзей, семьёй или по набору школы.
                </p>
                <button
                  type="button"
                  className="text-cta-cyan"
                  onClick={() => jumpSchedule("group")}
                >
                  Проверить свободные места в группах →
                </button>
              </div>
            </div>

            <div className="hero-cta-row">
              <a href="#schedule" className="btn btn-yellow">
                Записаться на занятие
              </a>
              <a href="#simulator" className="btn btn-outline-light">
                Рассчитать формат и склон
              </a>
              <span className="hero-resorts-inline">
                Шымбулак · Ак-Булак · Ой-Карагай · Лесная Сказка
              </span>
            </div>
          </div>
        </section>

        {/* 2. DIRECTIONS — All 5 real snow-school.kz directions in editorial layout */}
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
                        if (currentDirection.discipline !== "both") {
                          setDiscipline(currentDirection.discipline);
                        }
                        if (
                          ["individual", "group", "kids"].includes(
                            currentDirection.format
                          )
                        ) {
                          jumpSchedule(currentDirection.format);
                        } else {
                          jumpSchedule("all");
                        }
                      }}
                    >
                      Выбрать время по этому направлению
                    </button>
                    <a
                      href={`https://wa.me/${settings.whatsappNumber}`}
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

        {/* 3. PRICES — Exact snow-school.kz tariff ledger */}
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
                        <td>
                          <strong>{t.title}</strong>
                          <div className="cell-sub">{t.subtitle}</div>
                        </td>
                        <td>{t.durationLabel}</td>
                        <td>{t.pricingUnit}</td>
                        <td>
                          <strong
                            className={isGrp ? "text-cyan" : "text-yellow"}
                          >
                            {t.priceKzt.toLocaleString("ru-RU")} ₸
                          </strong>
                        </td>
                        <td>
                          {Math.round(t.priceKzt * 0.3).toLocaleString("ru-RU")} ₸
                        </td>
                        <td className="td-right">
                          <button
                            type="button"
                            className="table-action-link"
                            onClick={() => jumpSchedule(t.format)}
                          >
                            К расписанию →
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
                Внетрассовое катание с гидом (полный день, обязательны бипер, щуп и
                лопата) рассчитывается индивидуально по маршруту.
              </span>
            </div>
          </div>
        </section>

        {/* 4. TURN & SLOPE SIMULATOR + ADVISOR */}
        <TurnSimulator
          angle={angle}
          onAngleChange={setAngle}
          discipline={discipline === "all" ? "snowboard" : discipline}
          onDisciplineChange={(d) => setDiscipline(d)}
          weatherMode={settings.weatherMode}
          slots={slots}
          onSelectSlot={openBookingForSlot}
          onFilterByAngle={() => {
            setFilterByAngle(true);
            setFormatFilter("all");
            document
              .getElementById("schedule")
              ?.scrollIntoView({ behavior: "smooth" });
          }}
        />

        {/* 5. LIVE SCHEDULE & BOOKING */}
        <section
          id="schedule"
          data-track-section="schedule"
          className="editorial-section"
        >
          <div className="wrap">
            <div className="section-heading-row">
              <div>
                <span className="kicker-line">ОНЛАЙН-РАСПИСАНИЕ И ЗАПИСЬ</span>
                <h2>Свободные окна инструкторов</h2>
              </div>

              <div className="filter-controls-row">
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
                    Все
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

                {filterByAngle && (
                  <button
                    type="button"
                    className="clear-filter-btn"
                    onClick={() => setFilterByAngle(false)}
                  >
                    Угол {angle}° ✕
                  </button>
                )}
              </div>
            </div>

            {visibleSlots.length === 0 ? (
              <div className="empty-panel">
                <p>
                  По выбранному фильтру свободных окон нет — сбросьте фильтр или
                  напишите Артуру Ковалевскому в WhatsApp для согласования времени.
                </p>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setFormatFilter("all");
                    setDiscipline("all");
                    setFilterByAngle(false);
                  }}
                >
                  Показать все окна
                </button>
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

        {/* 6. 4 RESORTS + GUIDES + PARTNER ALMATY-TRAVEL.KZ */}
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
                <span className="small-caps-label">ПАМЯТКИ ПЕРЕД ВЫЕЗДОМ В ГОРЫ</span>
                <div className="guides-list">
                  {guides.map((g) => (
                    <article key={g.id} className="guide-row">
                      <div>
                        <h4>{g.title}</h4>
                        <p>{g.summary}</p>
                      </div>
                      <span className="guide-time">{g.readMin}</span>
                    </article>
                  ))}
                </div>
              </div>

              <aside className="partner-box">
                <span className="small-caps-label">ПАРТНЁР ШКОЛЫ</span>
                <h3>Трансфер и индивидуальные туры по Казахстану</h3>
                <p>
                  Гостям из других городов и стран наше партнёрское агентство{" "}
                  <strong>almaty-travel.kz</strong> организует встречу в аэропорту,
                  трансфер на курорты и поездки на Чарынский каньон, озёра Кольсай
                  и Каинды.
                </p>
                <a
                  href={settings.partnerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline"
                >
                  Перейти на almaty-travel.kz ↗
                </a>
              </aside>
            </div>
          </div>
        </section>

        {/* 7. FAQ & DIRECT CONTACT ARTUR KOVALEVSKIY */}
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
                Согласование даты, точки встречи у канатной дороги и расчёт
                нестандартных программ (дети, фрирайд, большие семьи).
              </p>
              <a
                href={`tel:+${settings.whatsappNumber}`}
                className="contact-phone-big"
              >
                {settings.phoneDisplay}
              </a>
              <div className="stack-btns">
                <a
                  href={`https://wa.me/${settings.whatsappNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-yellow btn-block"
                >
                  Написать в WhatsApp
                </a>
                <a href="#schedule" className="btn btn-outline btn-block">
                  Выбрать время в расписании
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
            <a href="#resorts">Шымбулак · Ак-Булак · Ой-Карагай · Лесная Сказка</a>
          </div>

          <div className="footer-nav-col">
            <a href={`tel:+${settings.whatsappNumber}`}>
              {settings.phoneDisplay} ({settings.contactPerson})
            </a>
            <a href={settings.partnerUrl} target="_blank" rel="noreferrer">
              Трансфер и экскурсии: almaty-travel.kz ↗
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

      <BookingModal
        slot={selectedSlot}
        currentUser={currentUser}
        defaultRiders={modalDefaults.riders}
        skillAngle={angle}
        planSummary={modalDefaults.planSummary}
        onClose={() => setSelectedSlot(null)}
        onBooked={submitBooking}
      />
    </div>
  );
}
