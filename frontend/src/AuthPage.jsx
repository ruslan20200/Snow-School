import React, { useEffect, useState } from "react";
import { apiRequest } from "./api.js";
import { BrandHeader } from "./BrandHeader.jsx";

const STATUS_NAMES = {
  new: "Ожидает счёта TipTop Pay (30%)",
  prepaid_30: "Внесена предоплата 30%",
  on_slope: "Занятие на склоне",
  completed: "Завершено",
  cancelled: "Отменено",
};

export function AuthPage({ currentUser, onAuthSuccess, navigate }) {
  const [mode, setMode] = useState("signin"); // 'signin' | 'signup'
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Sign-in state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Sign-up state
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
      if (res.user.role === "admin") navigate("/admin");
      else if (res.user.role === "dispatcher") navigate("/dispatch");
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
      navigate("/account");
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
      if (res.user.role === "admin") navigate("/admin");
      else if (res.user.role === "dispatcher") navigate("/dispatch");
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
                Для учеников школы, инструкторов расписания и администратора.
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
                Сохраняйте историю занятий, статус предоплаты 30% и свой уровень
                подготовки.
              </p>

              <div className="field-row">
                <label htmlFor="signup-name">Имя и фамилия</label>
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
                <input
                  id="signup-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="+7 701 000 00 00"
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
            <summary>Быстрый вход по ролям (для демонстрации на защите)</summary>
            <div className="demo-accounts-grid">
              <button
                type="button"
                onClick={() =>
                  quickRoleFill("admin@snow-school.kz", "Admin2026!")
                }
              >
                <strong>Администратор (/admin)</strong>
                <span>Графики аналитики, роли, CMS тарифов</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  quickRoleFill("artur@snow-school.kz", "Slope2026!")
                }
              >
                <strong>Артур Ковалевский (/dispatch)</strong>
                <span>Пульт слотов, заявки, погода склона</span>
              </button>
              <button
                type="button"
                onClick={() => quickRoleFill("arman@client.kz", "Rider2026!")}
              >
                <strong>Ученик Арман (/account)</strong>
                <span>Личный кабинет и мои бронирования</span>
              </button>
            </div>
          </details>
        </div>
      </main>
    </div>
  );
}

export function AccountPage({ currentUser, onLogout, navigate }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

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

  async function handleCancel(code) {
    try {
      const res = await apiRequest(`account/bookings/${code}/cancel`, {
        method: "POST",
      });
      setBookings(res.bookings || []);
    } catch (err) {
      alert(err.message);
    }
  }

  const roleTitle =
    currentUser.role === "admin"
      ? "Главный администратор"
      : currentUser.role === "dispatcher"
        ? "Старший инструктор / Диспетчер"
        : "Ученик школы";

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
            {currentUser.role === "admin" && (
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() => navigate("/admin")}
              >
                Открыть Админ-панель
              </button>
            )}
            {(currentUser.role === "dispatcher" ||
              currentUser.role === "admin") && (
              <button
                type="button"
                className="btn btn-cyan"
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
                navigate("/");
              }}
            >
              Выйти из аккаунта
            </button>
          </div>
        </div>

        <section className="account-section">
          <h2>Мои записи на занятия</h2>
          {loading ? (
            <p className="muted-text">Загружаем историю записей…</p>
          ) : bookings.length === 0 ? (
            <div className="empty-panel">
              <p>У вас пока нет активных записей на склон.</p>
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() => navigate("/#schedule")}
              >
                Выбрать свободное окно
              </button>
            </div>
          ) : (
            <div className="ledger-list">
              {bookings.map((b) => (
                <article key={b.code} className="ledger-item">
                  <div>
                    <div className="ledger-meta">
                      <code className="ref-code">{b.code}</code>
                      <span>{b.resort}</span>
                      <span>{b.timeLabel}</span>
                    </div>
                    <h3>{b.tariffTitle}</h3>
                    <p className="muted-text">
                      {b.discipline === "ski" ? "Горные лыжи" : "Сноуборд"} ·{" "}
                      {b.ridersCount} чел. · Статус:{" "}
                      <strong className="text-cyan">
                        {STATUS_NAMES[b.status] || b.status}
                      </strong>
                    </p>
                    {b.planSummary && (
                      <p className="plan-inline-text">План: {b.planSummary}</p>
                    )}
                  </div>
                  <div className="ledger-price-col">
                    <strong>{b.totalKzt.toLocaleString("ru-RU")} ₸</strong>
                    <small>
                      Предоплата 30%: {b.prepayKzt.toLocaleString("ru-RU")} ₸
                    </small>
                    {b.status !== "cancelled" && b.status !== "completed" && (
                      <button
                        type="button"
                        className="cancel-link-btn"
                        onClick={() => handleCancel(b.code)}
                      >
                        Отменить запись
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
