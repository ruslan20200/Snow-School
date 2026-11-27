import React, { useState } from "react";
import { apiRequest, getVisitId, sendTelemetry } from "./api.js";

const SAMPLE_QUERIES = [
  "Нас двое друзей, сноуборд впервые, хотим в субботу утром на Шымбулаке",
  "Ребёнку 7 лет, горные лыжи с нуля на пологом склоне",
  "Один, уверенно езжу по синим трассам, хочу 2 часа карвинга",
];

function buildTurnCurve(angle) {
  const amp = 26 + Math.round((angle / 60) * 92);
  const cx = 250;
  return [
    `M ${cx} 20`,
    `C ${cx + amp} 72, ${cx + amp} 118, ${cx} 168`,
    `C ${cx - amp} 218, ${cx - amp} 266, ${cx} 316`,
    `C ${cx + amp * 0.8} 352, ${cx + amp * 0.6} 376, ${cx + 8} 396`,
  ].join(" ");
}

export function TurnSimulator({
  angle,
  onAngleChange,
  discipline,
  onDisciplineChange,
  weatherMode,
  slots,
  onSelectSlot,
  onFilterByAngle,
}) {
  const [query, setQuery] = useState(SAMPLE_QUERIES[0]);
  const [loading, setLoading] = useState(false);
  const [advice, setAdvice] = useState(null);

  const isStorm = weatherMode === "storm_upper";
  const zoneInfo =
    angle < 20
      ? {
          level: "Новичок",
          sector: "Учебный выкат 2260 м (Ак-Барс / Ой-Карагай)",
          slope: "8°–12°",
          radius: (20.5 - angle * 0.2).toFixed(1),
          note: "Пологий склон с траволатором. Рекомендуем 1,5 часа индивидуально (45 000 ₸) или мини-группу 2–5 чел. (40 000 ₸/чел.).",
        }
      : angle < 42
        ? {
            level: "Продолжающий",
            sector: "Средние трассы Комби-1 / Ак-Булак (2100–2650 м)",
            slope: "15°–22°",
            radius: (16.2 - (angle - 20) * 0.18).toFixed(1),
            note: "Переход к связанным резаным дугам без сброса пятки. Оптимален урок 2 часа (60 000 ₸) или группа своего темпа.",
          }
        : {
            level: "Опытный",
            sector: isStorm
              ? "Средний сектор 2650 м (перевал 3200 м закрыт по ветру)"
              : "Талгарский перевал 3200 м и крутой профиль",
            slope: isStorm ? "20°–25°" : "26°–34°",
            radius: (11.8 - (angle - 42) * 0.14).toFixed(1),
            note: "Высокие углы закантовки и переменный рельеф: полдня 3 часа (120 000 ₸) или внетрассовый день с гидом.",
          };

  async function handleAsk(customText) {
    const prompt = typeof customText === "string" ? customText : query;
    if (!prompt.trim()) return;
    setQuery(prompt);
    setLoading(true);
    try {
      const res = await apiRequest("advisor", {
        method: "POST",
        body: {
          prompt,
          disciplineHint: discipline,
          angleHint: angle,
          visitId: getVisitId(),
        },
      });
      setAdvice(res);
      if (res.parsed?.discipline) onDisciplineChange(res.parsed.discipline);
      if (Number.isFinite(res.parsed?.angle)) onAngleChange(res.parsed.angle);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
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
            <span className="kicker-line">ИНЖЕНЕРНЫЙ ПОДБОР ЗАНЯТИЯ</span>
            <h2>Профиль склона и расчёт формата</h2>
          </div>
          <p className="section-desc">
            Выберите свой текущий уровень на канте или напишите своими словами, кто
            едет кататься — система рассчитает точную стоимость и программу по
            правилам школы.
          </p>
        </div>

        <div className="instrument-grid">
          {/* Left: Slope & Angle Instrument */}
          <div className="instrument-panel">
            <div className="instrument-top">
              <div>
                <span className="small-caps-label">УРОВЕНЬ И УГОЛ НА КАНТЕ</span>
                <div className="angle-value-row">
                  <strong>{angle}°</strong>
                  <span className="level-tag">{zoneInfo.level}</span>
                </div>
              </div>

              <div className="segmented-switch" role="group" aria-label="Снаряд">
                <button
                  type="button"
                  className={discipline === "snowboard" ? "active" : ""}
                  onClick={() => onDisciplineChange("snowboard")}
                >
                  Сноуборд
                </button>
                <button
                  type="button"
                  className={discipline === "ski" ? "active" : ""}
                  onClick={() => onDisciplineChange("ski")}
                >
                  Горные лыжи
                </button>
              </div>
            </div>

            <div className="range-block">
              <label htmlFor="slope-angle-range" className="sr-label">
                Передвиньте ползунок от первого выхода на склон до крутого карвинга
              </label>
              <input
                id="slope-angle-range"
                type="range"
                min="5"
                max="60"
                value={angle}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onAngleChange(val);
                  sendTelemetry({
                    section: "simulator",
                    interacted: true,
                    discipline,
                    meta: `angle:${val}`,
                  });
                }}
              />
              <div className="range-scale">
                <span>5° Впервые на снегу</span>
                <span>28° Синие трассы</span>
                <span>60° Крутой склон</span>
              </div>
            </div>

            <svg
              viewBox="0 0 500 410"
              className="topographic-svg"
              role="img"
              aria-label="Схема высотных зон Шымбулака и линии дуги"
            >
              <rect
                x="12"
                y="12"
                width="476"
                height="116"
                fill={isStorm ? "rgba(255,138,122,0.08)" : "rgba(243,198,35,0.04)"}
                stroke={angle >= 42 ? "#F3C623" : "#2B2E30"}
              />
              <rect
                x="12"
                y="140"
                width="476"
                height="122"
                fill="rgba(31,184,195,0.04)"
                stroke={angle >= 20 && angle < 42 ? "#1FB8C3" : "#2B2E30"}
              />
              <rect
                x="12"
                y="274"
                width="476"
                height="122"
                fill="rgba(255,255,255,0.015)"
                stroke={angle < 20 ? "#1FB8C3" : "#2B2E30"}
              />

              <text x="24" y="36" fill="#A3A9AC" fontSize="11" fontFamily="monospace">
                3200 М · ТАЛГАРСКИЙ ПЕРЕВАЛ {isStorm ? "— ЗАКРЫТ ПО ВЕТРУ" : ""}
              </text>
              <text x="24" y="164" fill="#A3A9AC" fontSize="11" fontFamily="monospace">
                2650 М · СРЕДНИЕ ТРАССЫ КОМБИ-1 / АК-БУЛАК
              </text>
              <text x="24" y="298" fill="#A3A9AC" fontSize="11" fontFamily="monospace">
                2260 М · УЧЕБНЫЙ СКЛОН (ДЕТИ С 5 ЛЕТ И СТАРТ С НУЛЯ)
              </text>

              <line
                x1="250"
                y1="16"
                x2="250"
                y2="396"
                stroke="#2B2E30"
                strokeDasharray="4 6"
              />
              <path
                d={buildTurnCurve(angle)}
                fill="none"
                stroke="#1FB8C3"
                strokeWidth="3.5"
              />
              <circle
                cx={250 + (26 + Math.round((angle / 60) * 92)) * 0.75}
                cy="95"
                r="5"
                fill="#F3C623"
              />
              <circle
                cx={250 - (26 + Math.round((angle / 60) * 92)) * 0.75}
                cy="242"
                r="5"
                fill="#1FB8C3"
              />
            </svg>

            <div className="slope-specs-row">
              <div>
                <span>Рекомендуемая зона</span>
                <strong>{zoneInfo.sector}</strong>
              </div>
              <div>
                <span>Уклон / Радиус</span>
                <strong>
                  {zoneInfo.slope} · R {zoneInfo.radius} м
                </strong>
              </div>
            </div>
            <p className="instrument-note">{zoneInfo.note}</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onFilterByAngle}
            >
              Показать свободные окна под этот уровень
            </button>
          </div>

          {/* Right: Natural-Language Calculator & Advisor */}
          <div className="instrument-panel">
            <span className="small-caps-label">РАСЧЁТ УРОКА ПО ВАШЕЙ ЗАДАЧЕ</span>
            <h3>Опишите состав компании и опыт одной фразой</h3>
            <p className="muted-text">
              Помощник сравнит индивидуальный тариф и мини-группу 2–5 человек,
              посчитает предоплату 30% и составит план занятия.
            </p>

            <div className="sample-queries">
              {SAMPLE_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="query-preset-btn"
                  onClick={() => handleAsk(q)}
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              className="advisor-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
            >
              <label htmlFor="advisor-input" className="visually-hidden">
                Ваш запрос по обучению
              </label>
              <input
                id="advisor-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Например: Нас трое друзей, лыжи, хотим на 2 часа в субботу…"
              />
              <button type="submit" className="btn btn-yellow" disabled={loading}>
                {loading ? "Считаем…" : "Рассчитать"}
              </button>
            </form>

            {advice ? (
              <div className="advice-output">
                <div className="advice-summary-bar">
                  <span>{advice.parsed.disciplineLabel}</span>
                  <span>{advice.parsed.ridersCount} чел.</span>
                  <span>{advice.parsed.resort}</span>
                  <span>{advice.parsed.levelLabel}</span>
                </div>

                <h4>{advice.recommendation.headline}</h4>
                <p className="advice-explanation">
                  {advice.recommendation.explanation}
                </p>

                <div className="advice-payment-split">
                  <div>
                    <span>Полная стоимость</span>
                    <strong className="text-yellow">
                      {advice.recommendation.totalKzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                  <div>
                    <span>Предоплата 30% (TipTop Pay)</span>
                    <strong className="text-cyan">
                      {advice.recommendation.prepay30Kzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                  <div>
                    <span>На месте в день урока (70%)</span>
                    <strong>
                      {advice.recommendation.onSlope70Kzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                </div>

                <ol className="clean-plan-list">
                  {advice.plan.map((st) => (
                    <li key={st.window}>
                      <span className="plan-time">{st.window}</span>
                      <div>
                        <strong>{st.title}</strong>
                        <p>{st.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>

                {advice.recommendedSlotId && (
                  <button
                    type="button"
                    className="btn btn-cyan btn-block"
                    onClick={() => {
                      const found = slots.find(
                        (s) => s.id === advice.recommendedSlotId
                      );
                      if (found) {
                        onSelectSlot(found, {
                          riders: advice.parsed.ridersCount,
                          planSummary: advice.plan
                            .map((p) => `${p.window}: ${p.title}`)
                            .join(" | "),
                        });
                      }
                    }}
                  >
                    Записаться на подходящее окно
                  </button>
                )}
              </div>
            ) : (
              <div className="advice-placeholder">
                <p>
                  Нажмите на один из примеров выше или введите свой вариант, чтобы
                  сразу увидеть расчёт стоимости и план занятия по минутам.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
