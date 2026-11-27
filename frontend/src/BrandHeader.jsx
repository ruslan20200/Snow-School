import React, { useState } from "react";

export function MountainLogo() {
  return (
    <span className="brand-logo" aria-hidden="true">
      <svg viewBox="0 0 54 32" width="38" height="23" fill="none">
        <path
          d="M3 29L18.5 5L28 19.5L35.5 10L51 29H43.2L35.5 19L28 28.5L18.5 14.2L9.8 29H3Z"
          fill="#F4F5F5"
        />
        <path d="M18.5 5L23.5 12.6L18.5 14.2L14 12L18.5 5Z" fill="#1FB8C3" />
      </svg>
    </span>
  );
}

export function BrandHeader({ currentUser, navigate, onOpenBooking }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isHome = path === "/";

  const goSection = (hash) => {
    setMobileOpen(false);
    if (isHome) {
      const id = hash.replace(/^#/, "");
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate(`/${hash}`);
    }
  };

  const navLink = (hash, label) => (
    <a
      href={isHome ? hash : `/${hash}`}
      onClick={(e) => {
        e.preventDefault();
        goSection(hash);
      }}
    >
      {label}
    </a>
  );

  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <a
          href="/"
          className="brand-link"
          onClick={(e) => {
            e.preventDefault();
            setMobileOpen(false);
            navigate("/");
          }}
        >
          <MountainLogo />
          <span className="brand-wordmark">
            <strong>ALMATY</strong>
            <small>
              SNOWBOARD SCHOOL<em className="yellow-dot">.</em>
            </small>
          </span>
        </a>

        <nav className="primary-nav" aria-label="Разделы школы">
          {navLink("#directions", "Занятия")}
          {navLink("#prices", "Цены")}
          {navLink("#simulator", "Собрать выезд")}
          {navLink("#schedule", "Расписание")}
          {navLink("#resorts", "Курорты")}
          {navLink("#faq", "Вопросы")}
        </nav>

        <div className="header-actions">
          {currentUser ? (
            <>
              {currentUser.role === "admin" && (
                <a
                  href="/admin"
                  className={`role-nav-link desktop-only-link ${
                    path === "/admin" ? "active" : ""
                  }`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/admin");
                  }}
                >
                  Админ
                </a>
              )}
              {(currentUser.role === "dispatcher" ||
                currentUser.role === "admin") && (
                <a
                  href="/dispatch"
                  className={`role-nav-link desktop-only-link ${
                    path === "/dispatch" ? "active" : ""
                  }`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/dispatch");
                  }}
                >
                  Пульт
                </a>
              )}
              <a
                href="/account"
                className={`account-link ${path === "/account" ? "active" : ""}`}
                onClick={(e) => {
                  e.preventDefault();
                  setMobileOpen(false);
                  navigate("/account");
                }}
              >
                {currentUser.name.split(" ")[0]}
              </a>
            </>
          ) : (
            <a
              href="/login"
              className="account-link"
              onClick={(e) => {
                e.preventDefault();
                setMobileOpen(false);
                navigate("/login");
              }}
            >
              Войти
            </a>
          )}

          <button
            type="button"
            className="btn btn-cyan header-cta-btn"
            onClick={() => {
              setMobileOpen(false);
              if (onOpenBooking) onOpenBooking();
              else navigate("/#simulator");
            }}
          >
            Записаться
          </button>

          <button
            type="button"
            className="mobile-menu-toggle"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Закрыть меню" : "Открыть меню"}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="mobile-drawer" aria-label="Мобильное меню">
          <div className="wrap mobile-drawer-links">
            {navLink("#directions", "Направления обучения")}
            {navLink("#prices", "Прайс-лист (45 000 – 240 000 ₸)")}
            {navLink("#simulator", "Собрать своё занятие (Snow Pass)")}
            {navLink("#schedule", "Готовые окна инструкторов")}
            {navLink("#resorts", "Курорты и памятки")}
            {navLink("#faq", "Частые вопросы и контакты")}
            {currentUser ? (
              <>
                <a
                  href="/account"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileOpen(false);
                    navigate("/account");
                  }}
                >
                  Личный кабинет ({currentUser.name})
                </a>
                {(currentUser.role === "dispatcher" ||
                  currentUser.role === "admin") && (
                  <a
                    href="/dispatch"
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileOpen(false);
                      navigate("/dispatch");
                    }}
                  >
                    Пульт расписания (/dispatch)
                  </a>
                )}
                {currentUser.role === "admin" && (
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileOpen(false);
                      navigate("/admin");
                    }}
                  >
                    Админ-панель (/admin)
                  </a>
                )}
              </>
            ) : (
              <a
                href="/login"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileOpen(false);
                  navigate("/login");
                }}
              >
                Войти / Регистрация
              </a>
            )}
          </div>
        </nav>
      )}
      <div className="brand-divider-line" aria-hidden="true" />
    </header>
  );
}
