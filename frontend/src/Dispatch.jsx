import React, { useEffect, useState } from "react";
import { apiRequest } from "./api.js";
import { BrandHeader } from "./BrandHeader.jsx";

const BOOKING_STATUS_OPTIONS = [
  { value: "new", label: "Новая (ожидает счёта)" },
  { value: "prepaid_30", label: "Предоплата 30% внесена" },
  { value: "on_slope", label: "На склоне" },
  { value: "completed", label: "Завершена" },
  { value: "cancelled", label: "Отменена (вернуть места)" },
];

export function Dispatch({ currentUser, navigate, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newSlot, setNewSlot] = useState({
    tariffId: "grp-120",
    discipline: "snowboard",
    resort: "Шымбулак",
    dateLabel: "Воскресенье · 29 ноя",
    timeLabel: "11:00–13:00",
    period: "morning",
    instructorName: "Артур Ковалевский",
    sector: "lower",
  });

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  }

  useEffect(() => {
    if (!currentUser) {
      navigate("/login");
      return;
    }
    if (!["dispatcher", "admin"].includes(currentUser.role)) {
      setError(
        "У вашего аккаунта нет прав диспетчера. Войдите под сотрудником школы."
      );
      return;
    }
    apiRequest("dispatch/overview")
      .then(setData)
      .catch((err) => setError(err.message));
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
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate("/")}
          >
            На главную страницу
          </button>
        </main>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-shell">
        <BrandHeader currentUser={currentUser} navigate={navigate} />
        <main className="wrap account-layout">
          <p className="muted-text">Загружаем оперативный пульт…</p>
        </main>
      </div>
    );
  }

  const isStorm = data.settings.weatherMode === "storm_upper";

  async function setWeather(mode) {
    try {
      const res = await apiRequest("dispatch/weather", {
        method: "PUT",
        body: {
          weatherMode: mode,
          windMs: mode === "storm_upper" ? 18 : 3,
        },
      });
      setData(res);
      flash(
        mode === "storm_upper"
          ? "Включён штормовой режим: верхние уроки перенесены с 3200 м на 2650 м"
          : "Штатный режим восстановлен: открыты все сектора"
      );
    } catch (err) {
      flash(err.message);
    }
  }

  async function handleStatusChange(code, status) {
    try {
      const res = await apiRequest(`dispatch/bookings/${code}`, {
        method: "PUT",
        body: { status },
      });
      setData(res);
      flash(`Статус заявки ${code} обновлён`);
    } catch (err) {
      flash(err.message);
    }
  }

  async function handleAddSlot(e) {
    e.preventDefault();
    try {
      const res = await apiRequest("dispatch/slots", {
        method: "POST",
        body: newSlot,
      });
      setData(res);
      flash("Дополнительное окно добавлено в расписание");
    } catch (err) {
      flash(err.message);
    }
  }

  return (
    <div className="page-shell">
      <BrandHeader currentUser={currentUser} navigate={navigate} />
      <main className="wrap admin-main">
        <div className="admin-top-bar">
          <div>
            <span className="kicker-line">
              ОПЕРАТИВНЫЙ ПУЛЬТ РАСПИСАНИЯ · {currentUser.name.toUpperCase()}
            </span>
            <h1>Управление сменой и заявками на склоне</h1>
          </div>
          <div className="row-actions">
            {currentUser.role === "admin" && (
              <button
                type="button"
                className="btn btn-cyan"
                onClick={() => navigate("/admin")}
              >
                Перейти к аналитике и ролям (/admin)
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                await apiRequest("auth/logout", { method: "POST" });
                onLogout();
                navigate("/");
              }}
            >
              Выйти
            </button>
          </div>
        </div>

        {notice && (
          <div className="status-toast" role="status">
            {notice}
          </div>
        )}

        <div className="admin-two-col">
          <section className="admin-panel">
            <span className="small-caps-label">ПОГОДНЫЙ РЕЖИМ НА ТРАССАХ</span>
            <h2>Безопасность верхнего сектора (3200 м)</h2>
            <p className="muted-text">
              В соответствии с правилами школы инструктор и гид вправе перенести
              маршрут при ухудшении видимости или лавинной опасности.
            </p>
            <div className="weather-btn-pair">
              <button
                type="button"
                className={`mode-card-btn ${!isStorm ? "active-cyan" : ""}`}
                onClick={() => setWeather("optimal")}
              >
                <strong>Штатная погода (2260–3200 м)</strong>
                <span>Все канатные дороги и перевал открыты</span>
              </button>
              <button
                type="button"
                className={`mode-card-btn ${isStorm ? "active-yellow" : ""}`}
                onClick={() => setWeather("storm_upper")}
              >
                <strong>Ветер / Туман выше 2800 м</strong>
                <span>Авто-перенос верхних занятий на средний склон 2650 м</span>
              </button>
            </div>
          </section>

          <form className="admin-panel" onSubmit={handleAddSlot}>
            <span className="small-caps-label">ДОБАВЛЕНИЕ ОКНА В ШАХМАТКУ</span>
            <h2>Открыть новый слот записи</h2>
            <div className="form-grid-2">
              <div className="field-row">
                <label htmlFor="d-tariff">Тариф</label>
                <select
                  id="d-tariff"
                  value={newSlot.tariffId}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, tariffId: e.target.value })
                  }
                >
                  {data.tariffs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.priceKzt.toLocaleString("ru-RU")} ₸)
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-row">
                <label htmlFor="d-resort">Курорт</label>
                <select
                  id="d-resort"
                  value={newSlot.resort}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, resort: e.target.value })
                  }
                >
                  <option value="Шымбулак">Шымбулак</option>
                  <option value="Ак-Булак">Ак-Булак</option>
                  <option value="Ой-Карагай">Ой-Карагай</option>
                  <option value="Лесная Сказка">Лесная Сказка</option>
                </select>
              </div>
              <div className="field-row">
                <label htmlFor="d-disc">Дисциплина</label>
                <select
                  id="d-disc"
                  value={newSlot.discipline}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, discipline: e.target.value })
                  }
                >
                  <option value="snowboard">Сноуборд</option>
                  <option value="ski">Горные лыжи</option>
                </select>
              </div>
              <div className="field-row">
                <label htmlFor="d-time">Дата и время</label>
                <input
                  id="d-time"
                  type="text"
                  value={newSlot.timeLabel}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, timeLabel: e.target.value })
                  }
                />
              </div>
            </div>
            <button type="submit" className="btn btn-yellow">
              Добавить окно в расписание
            </button>
          </form>
        </div>

        <section className="admin-panel">
          <span className="small-caps-label">ЖУРНАЛ ЗАЯВОК И ПРЕДОПЛАТ 30%</span>
          <h2>Записи учеников ({data.bookings.length})</h2>
          <div className="table-scroll">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Ученик и телефон</th>
                  <th>Курорт и тариф</th>
                  <th>Расчёт (30% / Полная)</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {data.bookings.map((b) => (
                  <tr key={b.code}>
                    <td>
                      <code className="ref-code">{b.code}</code>
                      {b.weatherShifted && (
                        <span className="shift-pill">Перенос 2650 м</span>
                      )}
                    </td>
                    <td>
                      <strong>{b.riderName}</strong> ({b.ridersCount} чел.)
                      <div className="cell-sub">{b.phone}</div>
                      {b.notes && <div className="cell-sub">{b.notes}</div>}
                    </td>
                    <td>
                      <strong>{b.resort}</strong> · {b.timeLabel}
                      <div className="cell-sub">
                        {b.tariffTitle} (
                        {b.discipline === "ski" ? "Горные лыжи" : "Сноуборд"})
                      </div>
                    </td>
                    <td>
                      <strong className="text-yellow">
                        {b.prepayKzt.toLocaleString("ru-RU")} ₸
                      </strong>{" "}
                      / {b.totalKzt.toLocaleString("ru-RU")} ₸
                    </td>
                    <td>
                      <select
                        aria-label={`Статус заявки ${b.code}`}
                        value={b.status}
                        onChange={(e) =>
                          handleStatusChange(b.code, e.target.value)
                        }
                      >
                        {BOOKING_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
