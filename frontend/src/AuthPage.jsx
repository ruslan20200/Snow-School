import React, { useEffect, useState } from "react";
import { apiRequest, formatPhoneInput } from "./api.js";
import { BrandHeader } from "./BrandHeader.jsx";
import { FloatingWhatsApp } from "./FloatingWhatsApp.jsx";

const STATUS_NAMES = {
  new: "Ожидает счёта TipTop Pay (30%)",
  prepaid_30: "Внесена предоплата 30%",
  on_slope: "Занятие на склоне",
  completed: "Завершено",
  cancelled: "Отменено",
};

const CHECKLIST_ITEMS = [
  { key: "helmet", label: "Защитный шлем (обязателен — свой или в прокате)" },
  { key: "gloves", label: "Непромокаемые перчатки и маска от солнца / ветра" },
  { key: "early40", label: "Выехать с запасом 40 минут на прокат и канатку" },
  { key: "skipass", label: "Пополнить ски-пасс курорта в кассе или онлайн" },
];

export function AuthPage({ currentUser, onAuthSuccess, navigate }) {
  const [mode, setMode] = useState("signin");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");

  async function handleSignIn(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest("auth/login", {
        method: "POST",
        body: { email: loginEmail, password: loginPassword },
      });
      onAuthSuccess(res.user);
      const returnTo = sessionStorage.getItem("snow_return_to");
      sessionStorage.removeItem("snow_return_to");
      if (res.user.role === "admin") navigate("/admin");
      else if (res.user.role === "dispatcher") navigate("/dispatch");
      else if (returnTo) navigate(returnTo);
      else navigate("/account");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest("auth/register", {
        method: "POST",
        body: {
          name: regName,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
        },
      });
      onAuthSuccess(res.user);
      const returnTo = sessionStorage.getItem("snow_return_to");
      sessionStorage.removeItem("snow_return_to");
      navigate(returnTo || "/account");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function quickRoleFill(email, password) {
    setMode("signin");
    setLoginEmail(email);
    setLoginPassword(password);
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest("auth/login", {
        method: "POST",
        body: { email, password },
      });
      onAuthSuccess(res.user);
      const returnTo = sessionStorage.getItem("snow_return_to");
      sessionStorage.removeItem("snow_return_to");
      if (res.user.role === "admin") navigate("/admin");
      else if (res.user.role === "dispatcher") navigate("/dispatch");
      else if (returnTo) navigate(returnTo);
      else navigate("/account");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-shell">
      <BrandHeader currentUser={currentUser} navigate={navigate} />
      <main className="wrap auth-layout">
        <div className="auth-card">
          <div className="auth-mode-switch" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              className={mode === "signin" ? "active" : ""}
              onClick={() => {
                setMode("signin");
                setError("");
              }}
            >
              Вход в аккаунт
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={mode === "signup" ? "active" : ""}
              onClick={() => {
                setMode("signup");
                setError("");
              }}
            >
              Регистрация ученика
            </button>
          </div>

          {mode === "signin" ? (
            <form onSubmit={handleSignIn} className="clean-form">
              <h1>Вход в личный кабинет</h1>
              <p className="form-subcopy">
                Управляйте своими записями, переносите время и отмечайте чек-лист
                выезда.
              </p>

              <div className="field-row">
                <label htmlFor="signin-email">Электронная почта</label>
                <input
                  id="signin-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck="false"
                  enterKeyHint="next"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>

              <div className="field-row">
                <div className="label-between">
                  <label htmlFor="signin-password">Пароль</label>
                  <button
                    type="button"
                    className="text-toggle-btn"
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? "Скрыть пароль" : "Показать пароль"}
                  </button>
                </div>
                <input
                  id="signin-password"
                  name="password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>

              {error && (
                <div className="error-banner" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-yellow btn-block"
                disabled={loading}
              >
                {loading ? "Проверяем…" : "Войти в аккаунт"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="clean-form">
              <h1>Создать аккаунт ученика</h1>
              <p className="form-subcopy">
                Все заявки с вашим номером телефона автоматически появятся в
                кабинете.
              </p>

              <div className="field-row">
                <label htmlFor="signup-name">Ваше имя</label>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  required
                  minLength={2}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Арман Сатпаев"
                />
              </div>

              <div className="field-row">
                <label htmlFor="signup-email">Электронная почта</label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck="false"
                  enterKeyHint="next"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="field-row">
                <label htmlFor="signup-phone">Телефон для WhatsApp</label>
                <span className="input-hint">
                  Достаточно ввести 10 цифр (например: 707 940 17 55) — код +7
                  подставится сам
                </span>
                <input
                  id="signup-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  value={regPhone}
                  onChange={(e) =>
                    setRegPhone(formatPhoneInput(e.target.value, regPhone))
                  }
                  placeholder="707 940 17 55"
                />
              </div>

              <div className="field-row">
                <div className="label-between">
                  <label htmlFor="signup-password">
                    Пароль (не менее 6 символов)
                  </label>
                  <button
                    type="button"
                    className="text-toggle-btn"
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? "Скрыть пароль" : "Показать пароль"}
                  </button>
                </div>
                <input
                  id="signup-password"
                  name="new-password"
                  type={showPass ? "text" : "password"}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                />
              </div>

              {error && (
                <div className="error-banner" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-cyan btn-block"
                disabled={loading}
              >
                {loading ? "Создаём…" : "Создать аккаунт"}
              </button>
            </form>
          )}

          <details className="demo-accounts-box">
            <summary>Демо-доступ по ролям для проверки жюри</summary>
            <div className="demo-accounts-grid">
              <button
                type="button"
                onClick={() =>
                  quickRoleFill("admin@snow-school.kz", "Asus2027")
                }
              >
                <strong>Администратор (/admin)</strong>
                <span>Графики аналитики, роли, CMS тарифов</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  quickRoleFill("artur@snow-school.kz", "Asus2027")
                }
              >
                <strong>Артур Ковалевский (/dispatch)</strong>
                <span>Управление слотами, своё расписание и погода</span>
              </button>
              <button
                type="button"
                onClick={() => quickRoleFill("arman@client.kz", "Asus2027")}
              >
                <strong>Ученик Арман (/account)</strong>
                <span>Пропуск Snow Pass, перенос времени и чек-лист</span>
              </button>
            </div>
          </details>
        </div>
      </main>
      <FloatingWhatsApp />
    </div>
  );
}

export function AccountPage({ currentUser, onLogout, navigate }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [rescheduleCode, setRescheduleCode] = useState(null);
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("11:00");

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }

  useEffect(() => {
    if (!currentUser) {
      navigate("/login");
      return;
    }
    apiRequest("account/bookings")
      .then((res) => setBookings(res.bookings || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [currentUser]);

  if (!currentUser) return null;

  async function patchBooking(code, patch, okMsg) {
    try {
      const res = await apiRequest(`account/bookings/${code}`, {
        method: "PUT",
        body: patch,
      });
      setBookings(res.bookings || []);
      if (okMsg) notify(okMsg);
      setRescheduleCode(null);
    } catch (err) {
      notify(err.message);
    }
  }

  async function handleCancel(code) {
    try {
      const res = await apiRequest(`account/bookings/${code}/cancel`, {
        method: "POST",
      });
      setBookings(res.bookings || []);
      notify(`Запись ${code} отменена`);
    } catch (err) {
      notify(err.message);
    }
  }

  const roleTitle =
    currentUser.role === "admin"
      ? "Главный администратор"
      : currentUser.role === "dispatcher"
        ? "Старший инструктор / Диспетчер"
        : "Личный кабинет ученика";

  return (
    <div className="page-shell">
      <BrandHeader currentUser={currentUser} navigate={navigate} />
      <main className="wrap account-layout">
        <div className="account-top-bar">
          <div>
            <span className="kicker-line">{roleTitle}</span>
            <h1>{currentUser.name}</h1>
            <p className="muted-text">
              {currentUser.email}
              {currentUser.phone ? ` · ${currentUser.phone}` : ""}
            </p>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-yellow"
              onClick={() => navigate("/#simulator")}
            >
              + Собрать новое занятие
            </button>
            {currentUser.role === "admin" && (
              <button
                type="button"
                className="btn btn-cyan"
                onClick={() => navigate("/admin")}
              >
                Админ-панель
              </button>
            )}
            {(currentUser.role === "dispatcher" ||
              currentUser.role === "admin") && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => navigate("/dispatch")}
              >
                Пульт расписания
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

        {toast && (
          <div className="status-toast" role="status">
            {toast}
          </div>
        )}

        <section className="account-section">
          <h2>Мои пропуска и управление расписанием</h2>
          {loading ? (
            <p className="muted-text">Загружаем ваши записи…</p>
          ) : bookings.length === 0 ? (
            <div className="empty-panel">
              <p>У вас пока нет активных пропусков на склон.</p>
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() => navigate("/#simulator")}
              >
                Назначить свою дату и время
              </button>
            </div>
          ) : (
            <div className="rider-pass-list">
              {bookings.map((b) => {
                const editable =
                  b.status !== "cancelled" && b.status !== "completed";
                return (
                  <article key={b.code} className="rider-pass-card">
                    <div className="rider-pass-top">
                      <div>
                        <div className="ledger-meta">
                          <code className="ref-code">{b.code}</code>
                          {b.isCustomSchedule && (
                            <span className="custom-badge">СВОЁ РАСПИСАНИЕ</span>
                          )}
                          <span>{b.resort}</span>
                          <strong>{b.timeLabel}</strong>
                        </div>
                        <h3>{b.tariffTitle}</h3>
                        <p className="muted-text">
                          {b.discipline === "ski" ? "Горные лыжи" : "Сноуборд"} ·
                          Инструктор: <strong>{b.instructorName}</strong> · Статус:{" "}
                          <strong className="text-cyan">
                            {STATUS_NAMES[b.status] || b.status}
                          </strong>
                        </p>
                      </div>

                      <div className="ledger-price-col">
                        <strong className="text-yellow">
                          {b.totalKzt.toLocaleString("ru-RU")} ₸
                        </strong>
                        <small>
                          Предоплата 30%: {b.prepayKzt.toLocaleString("ru-RU")} ₸ ·
                          На месте: {b.onSlopeKzt.toLocaleString("ru-RU")} ₸
                        </small>
                      </div>
                    </div>

                    <div className="rider-pass-grid">
                      <div>
                        <p className="muted-text">
                          <strong>Точка встречи:</strong> {b.meetingPoint}
                        </p>
                        {b.planSummary && (
                          <p className="plan-inline-text">
                            <strong>План занятия:</strong> {b.planSummary}
                          </p>
                        )}

                        {editable && (
                          <div
                            className="row-actions"
                            style={{ marginTop: "14px", alignItems: "center" }}
                          >
                            <div className="count-stepper">
                              <span>Участников:</span>
                              <button
                                type="button"
                                aria-label="Уменьшить число участников"
                                disabled={b.ridersCount <= 1}
                                onClick={() =>
                                  patchBooking(
                                    b.code,
                                    { ridersCount: b.ridersCount - 1 },
                                    "Обновлено количество участников"
                                  )
                                }
                              >
                                −
                              </button>
                              <strong>{b.ridersCount}</strong>
                              <button
                                type="button"
                                aria-label="Добавить участника"
                                disabled={b.ridersCount >= 5}
                                onClick={() =>
                                  patchBooking(
                                    b.code,
                                    { ridersCount: b.ridersCount + 1 },
                                    "Обновлено количество участников"
                                  )
                                }
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              className="btn btn-outline"
                              onClick={() => {
                                setRescheduleCode(
                                  rescheduleCode === b.code ? null : b.code
                                );
                                setNewDate(
                                  new Date(Date.now() + 86400000 * 2)
                                    .toISOString()
                                    .slice(0, 10)
                                );
                              }}
                            >
                              Перенести дату / время
                            </button>

                            <a
                              href={b.whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-cyan"
                            >
                              Написать в WhatsApp по брони
                            </a>

                            <button
                              type="button"
                              className="cancel-link-btn"
                              onClick={() => handleCancel(b.code)}
                            >
                              Отменить запись
                            </button>
                          </div>
                        )}

                        {rescheduleCode === b.code && (
                          <div
                            className="reschedule-inline-panel"
                            style={{ marginTop: "12px" }}
                          >
                            <div className="field-row">
                              <label htmlFor={`rs-date-${b.code}`}>
                                Новая дата
                              </label>
                              <input
                                id={`rs-date-${b.code}`}
                                type="date"
                                value={newDate}
                                onChange={(e) => setNewDate(e.target.value)}
                              />
                            </div>
                            <div className="field-row">
                              <label htmlFor={`rs-time-${b.code}`}>
                                Удобное время
                              </label>
                              <select
                                id={`rs-time-${b.code}`}
                                value={newTime}
                                onChange={(e) => setNewTime(e.target.value)}
                              >
                                <option value="09:00">09:00</option>
                                <option value="10:30">10:30</option>
                                <option value="12:00">12:00</option>
                                <option value="14:00">14:00</option>
                                <option value="16:00">16:00</option>
                                <option value="19:00 (Ночное)">
                                  19:00 (Ночное)
                                </option>
                              </select>
                            </div>
                            <button
                              type="button"
                              className="btn btn-yellow"
                              onClick={() =>
                                patchBooking(
                                  b.code,
                                  { customDate: newDate, customTime: newTime },
                                  "Время занятия успешно перенесено"
                                )
                              }
                            >
                              Сохранить новое время
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="checklist-box">
                        <span className="small-caps-label">
                          ЧЕК-ЛИСТ ПЕРЕД ВЫЕЗДОМ В ГОРЫ
                        </span>
                        <div className="checklist-items">
                          {CHECKLIST_ITEMS.map((item) => {
                            const checked = Boolean(b.checklist?.[item.key]);
                            return (
                              <label key={item.key}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const nextList = {
                                      ...(b.checklist || {}),
                                      [item.key]: e.target.checked,
                                    };
                                    patchBooking(b.code, { checklist: nextList });
                                  }}
                                />
                                <span>{item.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <FloatingWhatsApp />
    </div>
  );
}
