import React from "react";

export function MountainLogo() {
  return (
    <span className="brand-logo" aria-hidden="true">
      <svg viewBox="0 0 54 32" width="42" height="25" fill="none">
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
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isHome = path === "/";

  const navLink = (hash, label) => (
    <a
      href={isHome ? hash : `/${hash}`}
      onClick={(e) => {
        if (!isHome) {
          e.preventDefault();
          navigate(`/${hash}`);
        }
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
          {navLink("#simulator", "Подбор склона")}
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
                  className={`role-nav-link ${path === "/admin" ? "active" : ""}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/admin");
                  }}
                >
                  Админ-панель
                </a>
              )}
              {(currentUser.role === "dispatcher" ||
                currentUser.role === "admin") && (
                <a
                  href="/dispatch"
                  className={`role-nav-link ${path === "/dispatch" ? "active" : ""}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/dispatch");
                  }}
                >
                  Пульт склона
                </a>
              )}
              <a
                href="/account"
                className={`account-link ${path === "/account" ? "active" : ""}`}
                onClick={(e) => {
                  e.preventDefault();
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
                navigate("/login");
              }}
            >
              Войти
            </a>
          )}

          <button
            type="button"
            className="btn btn-cyan"
            onClick={() => {
              if (onOpenBooking) {
                onOpenBooking();
              } else {
                navigate("/#schedule");
              }
            }}
          >
            Записаться
          </button>
        </div>
      </div>
      <div className="brand-divider-line" aria-hidden="true" />
    </header>
  );
}
