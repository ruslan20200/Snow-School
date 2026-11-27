import React, { useEffect, useState } from "react";
import { apiRequest } from "./api.js";
import { BrandHeader } from "./BrandHeader.jsx";

function TrafficAreaChart({ series }) {
  const [hoverIdx, setHoverIdx] = useState(series.length - 1);
  if (!series || series.length === 0) return null;

  const w = 680;
  const h = 230;
  const padL = 38;
  const padR = 18;
  const padT = 20;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxV = Math.max(10, ...series.map((d) => d.visits));

  const pts = series.map((d, idx) => {
    const x =
      padL +
      (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
    const y = padT + plotH - (d.visits / maxV) * plotH;
    const convY = padT + plotH - ((d.conversions || 0) / maxV) * plotH;
    return { ...d, x, y, convY };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${
    padT + plotH
  } L ${pts[0].x.toFixed(1)} ${padT + plotH} Z`;

  const active = pts[Math.min(pts.length - 1, Math.max(0, hoverIdx))] || pts[0];

  return (
    <div className="chart-box">
      <div className="chart-tooltip-bar">
        <span>
          Дата: <strong>{active.day.slice(5)}</strong>
        </span>
        <span>
          Визитов: <strong className="text-cyan">{active.visits}</strong>
        </span>
        <span>
          Заявок: <strong className="text-yellow">{active.conversions || 0}</strong>
        </span>
        <span>
          Среднее время: <strong>{active.avgSeconds || 0} сек</strong>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="analytics-svg"
        role="img"
        aria-label="График динамики посещений и заявок за 14 дней"
      >
        <defs>
          <linearGradient id="cyanArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1FB8C3" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#1FB8C3" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = padT + plotH - ratio * plotH;
          const val = Math.round(ratio * maxV);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="#2B2E30"
                strokeDasharray={ratio === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fill="#A3A9AC"
                fontSize="10"
                fontFamily="monospace"
              >
                {val}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#cyanArea)" />
        <path d={linePath} fill="none" stroke="#1FB8C3" strokeWidth="2.5" />

        <line
          x1={active.x}
          y1={padT}
          x2={active.x}
          y2={padT + plotH}
          stroke="#F3C623"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {pts.map((p, idx) => (
          <g
            key={p.day}
            onMouseEnter={() => setHoverIdx(idx)}
            style={{ cursor: "pointer" }}
          >
            <rect
              x={p.x - plotW / (pts.length * 2)}
              y={padT}
              width={plotW / pts.length}
              height={plotH}
              fill="transparent"
            />
            <circle
              cx={p.x}
              cy={p.y}
              r={idx === hoverIdx ? 5 : 3}
              fill={idx === hoverIdx ? "#F3C623" : "#1FB8C3"}
            />
            {(p.conversions || 0) > 0 && (
              <rect
                x={p.x - 3}
                y={p.convY - 6}
                width="6"
                height={padT + plotH - p.convY + 6}
                fill="#F3C623"
                opacity="0.85"
              />
            )}
            {idx % 2 === 0 && (
              <text
                x={p.x}
                y={h - 10}
                textAnchor="middle"
                fill="#A3A9AC"
                fontSize="10"
                fontFamily="monospace"
              >
                {p.day.slice(5)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="chart-legend">
        <span>
          <i className="dot-cyan" /> Посетители сайта по дням
        </span>
        <span>
          <i className="dot-yellow" /> Подтверждённые записи (столбцы)
        </span>
      </div>
    </div>
  );
}

function SectionRetentionChart({ sections }) {
  const maxStop = Math.max(1, ...sections.map((s) => s.stoppedHere));
  const peakExit = [...sections].sort((a, b) => b.stoppedHere - a.stoppedHere)[0];
  const peakDwell = [...sections].sort((a, b) => b.avgDwellSec - a.avgDwellSec)[0];

  return (
    <div className="retention-chart-wrap">
      <div className="insight-callout">
        <span>
          Дольше всего изучают: <strong>{peakDwell?.label}</strong> (в среднем{" "}
          {peakDwell?.avgDwellSec} сек)
        </span>
        <span>
          Чаще всего уходят после:{" "}
          <strong className="text-yellow">{peakExit?.label}</strong> (
          {peakExit?.stoppedHere} чел. · {peakExit?.stopPct}%)
        </span>
      </div>

      <div className="section-bars-table">
        {sections.map((sec) => {
          const stopBarW = Math.round((sec.stoppedHere / maxStop) * 100);
          return (
            <div key={sec.section} className="sec-analytics-row">
              <div className="sec-row-head">
                <strong>{sec.label}</strong>
                <div className="sec-metrics-inline">
                  <span>Дошли: {sec.reachPct}% ({sec.reached})</span>
                  <span className="text-cyan">Чтение: {sec.avgDwellSec} с</span>
                  <span className="text-yellow">
                    Остановились здесь: {sec.stoppedHere} ({sec.stopPct}%)
                  </span>
                </div>
              </div>
              <div className="dual-bar-grid">
                <div className="bar-track" title={`Дошли ${sec.reachPct}%`}>
                  <div
                    className="bar-fill-cyan"
                    style={{ width: `${Math.max(4, sec.reachPct)}%` }}
                  />
                </div>
                <div
                  className="bar-track"
                  title={`Остановились перед выходом: ${sec.stoppedHere}`}
                >
                  <div
                    className="bar-fill-yellow"
                    style={{ width: `${Math.max(4, stopBarW)}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminPanel({ currentUser, navigate, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("analytics");
  const [toast, setToast] = useState("");

  const [selectedTariffId, setSelectedTariffId] = useState("");
  const [draftForm, setDraftForm] = useState(null);
  const [heroLead, setHeroLead] = useState("");
  const [phoneDisplay, setPhoneDisplay] = useState("");

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }

  async function loadDashboard() {
    try {
      const res = await apiRequest("admin/dashboard");
      setData(res);
      setHeroLead(res.settings.heroLead);
      setPhoneDisplay(res.settings.phoneDisplay);
      const initialId = selectedTariffId || res.adminTariffs[0]?.id || "";
      setSelectedTariffId(initialId);
      const found = res.adminTariffs.find((t) => t.id === initialId);
      if (found) setDraftForm({ ...found.draft });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (!currentUser) {
      navigate("/login");
      return;
    }
    if (currentUser.role !== "admin") {
      setError(
        "Доступ закрыт: раздел аналитики и управления ролями доступен только главному администратору."
      );
      return;
    }
    loadDashboard();
  }, [currentUser]);

  if (!currentUser) return null;

  if (error) {
    return (
      <div className="page-shell">
        <BrandHeader currentUser={currentUser} navigate={navigate} />
        <main className="wrap account-layout">
          <div className="error-banner" role="alert">
            {error}
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-yellow"
              onClick={async () => {
                await apiRequest("auth/logout", { method: "POST" });
                onLogout();
                navigate("/login");
              }}
            >
              Сменить аккаунт (войти как администратор)
            </button>
            {currentUser.role === "dispatcher" && (
              <button
                type="button"
                className="btn btn-cyan"
                onClick={() => navigate("/dispatch")}
              >
                Перейти в пульт диспетчера
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate("/")}
            >
              На главную
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-shell">
        <BrandHeader currentUser={currentUser} navigate={navigate} />
        <main className="wrap account-layout">
          <p className="muted-text">Загружаем аналитику школы…</p>
        </main>
      </div>
    );
  }

  const { analytics } = data;

  async function handleRoleChange(userId, role) {
    try {
      const res = await apiRequest(`admin/users/${userId}/role`, {
        method: "PUT",
        body: { role },
      });
      setData(res);
      notify("Роль пользователя обновлена");
    } catch (err) {
      notify(err.message);
    }
  }

  async function saveTariffDraft() {
    if (!selectedTariffId || !draftForm) return;
    try {
      const res = await apiRequest(`admin/tariffs/${selectedTariffId}`, {
        method: "PUT",
        body: {
          title: draftForm.title,
          subtitle: draftForm.subtitle,
          priceKzt: Number(draftForm.priceKzt),
          durationLabel: draftForm.durationLabel,
        },
      });
      setData(res);
      notify("Черновик тарифа сохранён");
    } catch (err) {
      notify(err.message);
    }
  }

  async function publishTariff() {
    if (!selectedTariffId) return;
    try {
      await saveTariffDraft();
      const res = await apiRequest(
        `admin/tariffs/${selectedTariffId}/publish`,
        { method: "POST" }
      );
      setData(res);
      notify("Тариф опубликован на публичном сайте");
    } catch (err) {
      notify(err.message);
    }
  }

  async function saveSiteCopy(e) {
    e.preventDefault();
    try {
      const res = await apiRequest("admin/settings", {
        method: "PUT",
        body: { heroLead, phoneDisplay },
      });
      setData(res);
      notify("Тексты и WhatsApp-контакт школы обновлены");
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div className="page-shell">
      <BrandHeader currentUser={currentUser} navigate={navigate} />
      <main className="wrap admin-main">
        <div className="admin-top-bar">
          <div>
            <span className="kicker-line">
              АДМИНИСТРИРОВАНИЕ И ПРОДАЖИ · ALMATY SNOWBOARD SCHOOL
            </span>
            <h1>Аналитика поведения гостей, тарифы и права доступа</h1>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-cyan"
              onClick={() => navigate("/dispatch")}
            >
              Управление слотами и заявками (/dispatch)
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                await apiRequest("auth/logout", { method: "POST" });
                onLogout();
                navigate("/login");
              }}
            >
              Выйти
            </button>
          </div>
        </div>

        {toast && (
          <div className="status-toast" role="status">
            {toast}
          </div>
        )}

        <div className="kpi-strip-4">
          <div className="kpi-tile">
            <span>Всего визитов</span>
            <strong>{analytics.totalVisits}</strong>
            <small>Средняя сессия: {analytics.avgSessionSec} сек</small>
          </div>
          <div className="kpi-tile">
            <span>Активные заявки</span>
            <strong className="text-cyan">
              {analytics.revenue.activeBookings}
            </strong>
            <small>
              Из них со своим временем: {analytics.revenue.customScheduleCount || 0}
            </small>
          </div>
          <div className="kpi-tile">
            <span>Собрано предоплат 30%</span>
            <strong className="text-yellow">
              {analytics.revenue.collectedPrepayKzt.toLocaleString("ru-RU")} ₸
            </strong>
            <small>Через счета TipTop Pay</small>
          </div>
          <div className="kpi-tile">
            <span>Подтверждённый оборот</span>
            <strong>
              {analytics.revenue.totalPipelineKzt.toLocaleString("ru-RU")} ₸
            </strong>
            <small>Сумма всех активных записей</small>
          </div>
        </div>

        <nav className="admin-subnav" aria-label="Вкладки администратора">
          <button
            type="button"
            className={tab === "analytics" ? "active" : ""}
            onClick={() => setTab("analytics")}
          >
            Графики посещаемости и точек выхода
          </button>
          <button
            type="button"
            className={tab === "cms" ? "active" : ""}
            onClick={() => setTab("cms")}
          >
            Редактор тарифов и контакта WhatsApp
          </button>
          <button
            type="button"
            className={tab === "users" ? "active" : ""}
            onClick={() => setTab("users")}
          >
            Аккаунты и разделение ролей ({data.users.length})
          </button>
        </nav>

        {tab === "analytics" && (
          <div className="analytics-stack">
            <div className="admin-two-col">
              <section className="admin-panel">
                <span className="small-caps-label">ДИНАМИКА ЗА 14 ДНЕЙ</span>
                <h2>Посещаемость сайта и конверсия в запись</h2>
                <TrafficAreaChart series={analytics.dailySeries} />
              </section>

              <section className="admin-panel">
                <span className="small-caps-label">КАНАЛЫ И ИНТЕРЕС ПО ФОРМАТАМ</span>
                <h2>Откуда приходят гости и что выбирают</h2>

                <div className="channel-list">
                  {analytics.sources.map((s) => {
                    const pct = Math.round(
                      (s.visits / Math.max(1, analytics.totalVisits)) * 100
                    );
                    return (
                      <div key={s.source} className="channel-item">
                        <div className="channel-head">
                          <strong>{s.source}</strong>
                          <span>
                            {s.visits} визитов ({pct}%) · {s.conversions || 0} броней
                          </span>
                        </div>
                        <div className="bar-track">
                          <div
                            className="bar-fill-cyan"
                            style={{ width: `${Math.max(5, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="split-cards-mini">
                  {analytics.formatSplit.map((f, idx) => (
                    <div key={idx} className="mini-stat-box">
                      <span>
                        {f.format === "group" ? "Группа 2–5" : "Индивидуально"} ·{" "}
                        {f.discipline === "ski" ? "Лыжи" : "Сноуборд"}
                      </span>
                      <strong>{f.count} зан.</strong>
                      <small>{(f.sumKzt || 0).toLocaleString("ru-RU")} ₸</small>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="admin-panel">
              <span className="small-caps-label">
                КАРТА ВНИМАНИЯ И ТОЧЕК ВЫХОДА ПО СЕКЦИЯМ САЙТА
              </span>
              <h2>Где посетители задерживаются и на каком блоке уходят</h2>
              <SectionRetentionChart sections={analytics.sectionAnalytics} />
            </section>
          </div>
        )}

        {tab === "cms" && (
          <div className="admin-two-col">
            <section className="admin-panel">
              <span className="small-caps-label">
                ТАРИФНАЯ СЕТКА (ЧЕРНОВИК → ПУБЛИКАЦИЯ)
              </span>
              <h2>Управление ценами без участия программиста</h2>

              <div className="tariff-picker-list">
                {data.adminTariffs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`tariff-pick-btn ${
                      selectedTariffId === t.id ? "active" : ""
                    }`}
                    onClick={() => {
                      setSelectedTariffId(t.id);
                      setDraftForm({ ...t.draft });
                    }}
                  >
                    <span>{t.draft.title}</span>
                    <strong>
                      {t.draft.priceKzt.toLocaleString("ru-RU")} ₸
                      {t.hasDraftChanges ? " *" : ""}
                    </strong>
                  </button>
                ))}
              </div>

              {draftForm && (
                <div className="clean-form">
                  <div className="field-row">
                    <label htmlFor="t-title">Название тарифа</label>
                    <input
                      id="t-title"
                      type="text"
                      value={draftForm.title}
                      onChange={(e) =>
                        setDraftForm({ ...draftForm, title: e.target.value })
                      }
                    />
                  </div>
                  <div className="field-row">
                    <label htmlFor="t-sub">Описание</label>
                    <textarea
                      id="t-sub"
                      rows={2}
                      value={draftForm.subtitle}
                      onChange={(e) =>
                        setDraftForm({ ...draftForm, subtitle: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-grid-2">
                    <div className="field-row">
                      <label htmlFor="t-price">Стоимость (₸)</label>
                      <input
                        id="t-price"
                        type="number"
                        value={draftForm.priceKzt}
                        onChange={(e) =>
                          setDraftForm({
                            ...draftForm,
                            priceKzt: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div className="field-row">
                      <label htmlFor="t-dur">Длительность</label>
                      <input
                        id="t-dur"
                        type="text"
                        value={draftForm.durationLabel}
                        onChange={(e) =>
                          setDraftForm({
                            ...draftForm,
                            durationLabel: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={saveTariffDraft}
                    >
                      Сохранить черновик
                    </button>
                    <button
                      type="button"
                      className="btn btn-yellow"
                      onClick={publishTariff}
                    >
                      Опубликовать на сайт
                    </button>
                  </div>
                </div>
              )}
            </section>

            <form className="admin-panel clean-form" onSubmit={saveSiteCopy}>
              <span className="small-caps-label">ПЕРВЫЙ ЭКРАН И КОНТАКТЫ</span>
              <h2>Описание и номер WhatsApp школы</h2>
              <div className="field-row">
                <label htmlFor="s-lead">Подзаголовок под главным H1</label>
                <textarea
                  id="s-lead"
                  rows={4}
                  value={heroLead}
                  onChange={(e) => setHeroLead(e.target.value)}
                />
              </div>
              <div className="field-row">
                <label htmlFor="s-phone">Контактный телефон / WhatsApp</label>
                <input
                  id="s-phone"
                  type="text"
                  value={phoneDisplay}
                  onChange={(e) => setPhoneDisplay(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-cyan">
                Сохранить изменения
              </button>
            </form>
          </div>
        )}

        {tab === "users" && (
          <section className="admin-panel">
            <span className="small-caps-label">
              УПРАВЛЕНИЕ ДОСТУПОМ (RBAC: УЧЕНИК / ДИСПЕТЧЕР / АДМИНИСТРАТОР)
            </span>
            <h2>Зарегистрированные аккаунты</h2>
            <div className="table-scroll">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Имя</th>
                    <th>Email и телефон</th>
                    <th>Текущая роль</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td>#{u.id}</td>
                      <td>
                        <strong>{u.name}</strong>
                      </td>
                      <td>
                        {u.email}
                        {u.phone ? <div className="cell-sub">{u.phone}</div> : null}
                      </td>
                      <td>
                        <select
                          aria-label={`Роль для ${u.email}`}
                          value={u.role}
                          disabled={u.id === currentUser.id}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        >
                          <option value="user">Ученик (только личный кабинет)</option>
                          <option value="dispatcher">
                            Диспетчер / Старший инструктор (/dispatch)
                          </option>
                          <option value="admin">
                            Администратор (/admin + полный доступ)
                          </option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
