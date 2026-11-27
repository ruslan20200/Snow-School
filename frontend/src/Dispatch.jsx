import React, { useEffect, useState } from "react";
import { apiRequest, buildWhatsAppUrl } from "./api.js";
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
  const [bookingFilter, setBookingFilter] = useState("all"); // all | custom | new | prepaid_30
  const [editingSlotId, setEditingSlotId] = useState(null);
  const [slotEditForm, setSlotEditForm] = useState({
    resort: "Шымбулак",
    dateLabel: "",
    timeLabel: "",
    instructorName: "",
  });

  const [newSlot, setNewSlot] = useState({
    tariffId: "grp-120",
    discipline: "snowboard",
    resort: "Шымбулак",
    dateLabel: "Понедельник · 30 ноя",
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
              Сменить аккаунт (войти как сотрудник)
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate("/")}
            >
              На главную страницу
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
          <p className="muted-text">Загружаем оперативный пульт…</p>
        </main>
      </div>
    );
  }

  const isStorm = data.settings.weatherMode === "storm_upper";
  const filteredBookings = data.bookings.filter((b) => {
    if (bookingFilter === "custom") return b.isCustomSchedule;
    if (bookingFilter === "new") return b.status === "new";
    if (bookingFilter === "prepaid_30") return b.status === "prepaid_30";
    return true;
  });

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

  async function updateBooking(code, patch, msg = "Заявка обновлена") {
    try {
      const res = await apiRequest(`dispatch/bookings/${code}`, {
        method: "PUT",
        body: patch,
      });
      setData(res);
      flash(`${msg} (${code})`);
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

  async function handleSaveSlotEdit(id) {
    try {
      const res = await apiRequest(`dispatch/slots/${id}`, {
        method: "PUT",
        body: slotEditForm,
      });
      setData(res);
      setEditingSlotId(null);
      flash("Слот расписания обновлён");
    } catch (err) {
      flash(err.message);
    }
  }

  async function handleDeleteSlot(id) {
    try {
      const res = await apiRequest(`dispatch/slots/${id}`, {
        method: "DELETE",
      });
      setData(res);
      flash("Слот удалён из расписания");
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
            <h1>Управление сменой, своим расписанием клиентов и слотами</h1>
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
                navigate("/login");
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
              При усилении ветра или тумане на перевале система автоматически
              переводит верхние занятия на защищённый средний склон 2650 м.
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
                <label htmlFor="d-date">День</label>
                <input
                  id="d-date"
                  type="text"
                  value={newSlot.dateLabel}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, dateLabel: e.target.value })
                  }
                />
              </div>
              <div className="field-row">
                <label htmlFor="d-time">Время</label>
                <input
                  id="d-time"
                  type="text"
                  value={newSlot.timeLabel}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, timeLabel: e.target.value })
                  }
                />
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
                <label htmlFor="d-inst">Инструктор</label>
                <input
                  id="d-inst"
                  type="text"
                  value={newSlot.instructorName}
                  onChange={(e) =>
                    setNewSlot({ ...newSlot, instructorName: e.target.value })
                  }
                />
              </div>
            </div>
            <button type="submit" className="btn btn-yellow">
              Добавить окно в расписание
            </button>
          </form>
        </div>

        {/* BOOKINGS TABLE WITH CUSTOM SCHEDULE SUPPORT & FILTERS */}
        <section className="admin-panel">
          <div className="step-header-between">
            <div>
              <span className="small-caps-label">ЖУРНАЛ ЗАЯВОК И СВОЕГО РАСПИСАНИЯ</span>
              <h2>Записи учеников ({filteredBookings.length})</h2>
            </div>
            <div className="segmented-switch">
              <button
                type="button"
                className={bookingFilter === "all" ? "active" : ""}
                onClick={() => setBookingFilter("all")}
              >
                Все ({data.bookings.length})
              </button>
              <button
                type="button"
                className={bookingFilter === "custom" ? "active" : ""}
                onClick={() => setBookingFilter("custom")}
              >
                Своё время клиента (
                {data.bookings.filter((b) => b.isCustomSchedule).length})
              </button>
              <button
                type="button"
                className={bookingFilter === "new" ? "active" : ""}
                onClick={() => setBookingFilter("new")}
              >
                Новые
              </button>
              <button
                type="button"
                className={bookingFilter === "prepaid_30" ? "active" : ""}
                onClick={() => setBookingFilter("prepaid_30")}
              >
                Оплачено 30%
              </button>
            </div>
          </div>

          <div className="table-scroll">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Ученик и связь</th>
                  <th>Курорт, время и инструктор</th>
                  <th>Расчёт (30% / Полная)</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((b) => {
                  const studentDigits = String(b.phone || "").replace(/\D/g, "");
                  const waStudent = studentDigits
                    ? buildWhatsAppUrl(
                        `Здравствуйте, ${b.riderName}! Школа Almaty Snowboard School по вашей записи ${b.code} (${b.resort}, ${b.timeLabel}).`,
                        studentDigits
                      )
                    : null;

                  return (
                    <tr key={b.code}>
                      <td>
                        <code className="ref-code">{b.code}</code>
                        {b.isCustomSchedule && (
                          <span className="custom-badge">СВОЁ ВРЕМЯ</span>
                        )}
                        {b.weatherShifted && (
                          <span className="shift-pill">Перенос 2650 м</span>
                        )}
                      </td>
                      <td>
                        <strong>{b.riderName}</strong> ({b.ridersCount} чел.)
                        <div className="cell-sub">{b.phone}</div>
                        {waStudent && (
                          <a
                            href={waStudent}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-wa-link"
                          >
                            Написать клиенту в WhatsApp ↗
                          </a>
                        )}
                      </td>
                      <td>
                        <strong>{b.resort}</strong> · {b.timeLabel}
                        <div className="cell-sub">
                          {b.tariffTitle} (
                          {b.discipline === "ski" ? "Горные лыжи" : "Сноуборд"})
                        </div>
                        <div className="assign-inst-row">
                          <input
                            type="text"
                            defaultValue={b.instructorName}
                            aria-label={`Инструктор для ${b.code}`}
                            onBlur={(e) => {
                              if (
                                e.target.value.trim() &&
                                e.target.value.trim() !== b.instructorName
                              ) {
                                updateBooking(
                                  b.code,
                                  { instructorName: e.target.value.trim() },
                                  "Назначен инструктор"
                                );
                              }
                            }}
                          />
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
                            updateBooking(
                              b.code,
                              { status: e.target.value },
                              "Обновлён статус"
                            )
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* MANAGE / EDIT / DELETE EXISTING SLOTS */}
        <section className="admin-panel">
          <span className="small-caps-label">УПРАВЛЕНИЕ ОКНАМИ ШАХМАТКИ</span>
          <h2>Действующие слоты расписания ({data.slots.length})</h2>
          <div className="table-scroll">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Курорт и дата</th>
                  <th>Время</th>
                  <th>Формат и снаряд</th>
                  <th>Инструктор</th>
                  <th>Занято мест</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.slots.map((sl) => {
                  const isEditing = editingSlotId === sl.id;
                  return (
                    <tr key={sl.id}>
                      <td>
                        {isEditing ? (
                          <div className="stack-mini">
                            <select
                              value={slotEditForm.resort}
                              onChange={(e) =>
                                setSlotEditForm({
                                  ...slotEditForm,
                                  resort: e.target.value,
                                })
                              }
                            >
                              <option value="Шымбулак">Шымбулак</option>
                              <option value="Ак-Булак">Ак-Булак</option>
                              <option value="Ой-Карагай">Ой-Карагай</option>
                              <option value="Лесная Сказка">Лесная Сказка</option>
                            </select>
                            <input
                              type="text"
                              value={slotEditForm.dateLabel}
                              onChange={(e) =>
                                setSlotEditForm({
                                  ...slotEditForm,
                                  dateLabel: e.target.value,
                                })
                              }
                            />
                          </div>
                        ) : (
                          <>
                            <strong>{sl.resort}</strong>
                            <div className="cell-sub">{sl.dateLabel}</div>
                          </>
                        )}
                      </td>
                      <td>
                        {isEditing ? (
                          <input
                            type="text"
                            value={slotEditForm.timeLabel}
                            onChange={(e) =>
                              setSlotEditForm({
                                ...slotEditForm,
                                timeLabel: e.target.value,
                              })
                            }
                          />
                        ) : (
                          sl.timeLabel
                        )}
                      </td>
                      <td>
                        {sl.tariffTitle}
                        <div className="cell-sub">
                          {sl.discipline === "ski" ? "Горные лыжи" : "Сноуборд"}
                        </div>
                      </td>
                      <td>
                        {isEditing ? (
                          <input
                            type="text"
                            value={slotEditForm.instructorName}
                            onChange={(e) =>
                              setSlotEditForm({
                                ...slotEditForm,
                                instructorName: e.target.value,
                              })
                            }
                          />
                        ) : (
                          sl.instructorName
                        )}
                      </td>
                      <td>
                        {sl.bookedSeats} / {sl.maxSeats}
                      </td>
                      <td>
                        <div className="row-actions">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="table-action-link"
                                onClick={() => handleSaveSlotEdit(sl.id)}
                              >
                                Сохранить
                              </button>
                              <button
                                type="button"
                                className="cancel-link-btn"
                                onClick={() => setEditingSlotId(null)}
                              >
                                Отмена
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="table-action-link"
                                onClick={() => {
                                  setEditingSlotId(sl.id);
                                  setSlotEditForm({
                                    resort: sl.resort,
                                    dateLabel: sl.dateLabel,
                                    timeLabel: sl.timeLabel,
                                    instructorName: sl.instructorName,
                                  });
                                }}
                              >
                                Изменить
                              </button>
                              <button
                                type="button"
                                className="cancel-link-btn"
                                onClick={() => handleDeleteSlot(sl.id)}
                              >
                                Удалить
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
