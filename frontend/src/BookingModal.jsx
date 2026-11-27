import React, { useEffect, useRef, useState } from "react";

export function BookingModal({
  slot,
  currentUser,
  defaultRiders = 1,
  skillAngle = 20,
  planSummary = "",
  onClose,
  onBooked,
}) {
  const dialogRef = useRef(null);
  const announcerRef = useRef(null);
  const [riderName, setRiderName] = useState("");
  const [phone, setPhone] = useState("");
  const [ridersCount, setRidersCount] = useState(1);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [result, setResult] = useState(null);

  const isGroup = slot?.format === "group";
  const minRiders = isGroup ? Math.min(2, slot?.remainingSeats || 1) : 1;
  const maxRiders = isGroup ? Math.max(1, slot?.remainingSeats || 1) : 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (slot) {
      if (currentUser) {
        setRiderName((prev) => prev || currentUser.name || "");
        setPhone((prev) => prev || currentUser.phone || "");
      }
      const initialCount = isGroup
        ? Math.min(maxRiders, Math.max(minRiders, defaultRiders || 2))
        : 1;
      setRidersCount(initialCount);
      setServerError("");
      setResult(null);
      if (!dialog.open) dialog.showModal();

      dialog.querySelectorAll("input, select, textarea").forEach((el) => {
        el.setAttribute("aria-invalid", "false");
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [slot, currentUser, defaultRiders, isGroup, maxRiders, minRiders]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onNativeClose = () => {
      if (slot) onClose();
    };
    dialog.addEventListener("close", onNativeClose);

    let onBackdropClick;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      onBackdropClick = (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      };
      dialog.addEventListener("click", onBackdropClick);
    }

    return () => {
      dialog.removeEventListener("close", onNativeClose);
      if (onBackdropClick) dialog.removeEventListener("click", onBackdropClick);
    };
  }, [slot, onClose]);

  const syncAria = (el, announce = false) => {
    if (!el?.matches?.("input, select, textarea")) return;
    let invalid = false;
    try {
      invalid = el.matches(":user-invalid");
    } catch {
      invalid = !el.validity.valid;
    }
    el.classList.toggle("user-invalid-fallback", invalid);
    el.setAttribute("aria-invalid", invalid ? "true" : "false");

    const errorId = el.dataset.error;
    if (errorId) {
      const ids = (el.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (invalid) ids.push(errorId);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");

      if (invalid && announce && announcerRef.current) {
        const errEl = document.getElementById(errorId);
        if (errEl) announcerRef.current.textContent = errEl.textContent || "";
      }
    }
  };

  const totalKzt = slot
    ? slot.format === "group"
      ? slot.priceKzt * ridersCount
      : slot.priceKzt
    : 0;
  const prepayKzt = Math.round(totalKzt * 0.3);

  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(":invalid");
      form.querySelectorAll("input, select, textarea").forEach((el) => {
        if (!el.validity.valid) {
          el.classList.add("user-invalid-fallback");
          el.setAttribute("aria-invalid", "true");
        }
      });
      firstInvalid?.focus();
      return;
    }

    setSubmitting(true);
    setServerError("");
    try {
      const resp = await onBooked({
        slotId: slot.id,
        riderName,
        phone,
        ridersCount,
        skillAngle,
        notes,
        planSummary,
      });
      if (resp.error) setServerError(resp.error);
      else setResult(resp);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div ref={announcerRef} aria-live="polite" className="visually-hidden" />
      <dialog
        ref={dialogRef}
        {...{ closedby: "any" }}
        aria-labelledby="modal-booking-title"
        className="editorial-dialog"
      >
        {slot && (
          <div className="dialog-body">
            <div className="dialog-header">
              <div>
                <span className="kicker-line">
                  {slot.resort.toUpperCase()} ·{" "}
                  {slot.discipline === "ski" ? "ГОРНЫЕ ЛЫЖИ" : "СНОУБОРД"}
                </span>
                <h2 id="modal-booking-title">
                  {result
                    ? `Заявка ${result.booking.code} принята`
                    : slot.tariffTitle}
                </h2>
              </div>
              <button
                type="button"
                className="dialog-close"
                onClick={() => dialogRef.current?.close()}
                aria-label="Закрыть окно записи"
              >
                ✕
              </button>
            </div>

            {result ? (
              <div className="booking-confirmed">
                <p className="confirm-lead">
                  Окно закреплено за вами в расписании школы. Для фиксации брони
                  согласуйте точку встречи с Артуром Ковалевским в WhatsApp и
                  внесите предоплату 30% по счёту TipTop Pay.
                </p>

                <div className="confirm-grid">
                  <div>
                    <span>Номер заявки</span>
                    <strong>{result.booking.code}</strong>
                  </div>
                  <div>
                    <span>Полная стоимость</span>
                    <strong>
                      {result.booking.totalKzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                  <div>
                    <span>Предоплата 30% (TipTop Pay)</span>
                    <strong className="text-yellow">
                      {result.booking.prepayKzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                  <div>
                    <span>На месте в день урока (70%)</span>
                    <strong className="text-cyan">
                      {result.booking.onSlopeKzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                </div>

                <div className="dialog-footer-btns">
                  <a
                    href={result.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-yellow"
                  >
                    Подтвердить в WhatsApp (+7 777 525 98 85)
                  </a>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => dialogRef.current?.close()}
                  >
                    Готово
                  </button>
                </div>
              </div>
            ) : (
              <form
                className="clean-form"
                onSubmit={handleSubmit}
                onBlur={(e) => syncAria(e.target, true)}
                onInput={(e) => syncAria(e.target, false)}
                onInvalid={(e) => syncAria(e.target, false)}
              >
                <div className="slot-info-bar">
                  <span>
                    {slot.dateLabel}, <strong>{slot.timeLabel}</strong>
                  </span>
                  <span>{slot.instructorName}</span>
                </div>

                {slot.weatherShifted && (
                  <p className="storm-note">{slot.shiftNote}</p>
                )}

                <div className="field-row">
                  <label htmlFor="book-name">Ваше имя *</label>
                  <span id="book-name-hint" className="input-hint">
                    Как к вам обращаться при согласовании места встречи
                  </span>
                  <input
                    id="book-name"
                    name="name"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    aria-describedby="book-name-hint"
                    data-error="book-name-err"
                    value={riderName}
                    onChange={(e) => setRiderName(e.target.value)}
                    placeholder="Арман"
                  />
                  <div id="book-name-err" className="input-error">
                    <span role="img" aria-label="Ошибка">
                      !
                    </span>{" "}
                    Укажите имя (минимум 2 символа).
                  </div>
                </div>

                <div className="field-row">
                  <label htmlFor="book-phone">Телефон / WhatsApp *</label>
                  <span id="book-phone-hint" className="input-hint">
                    Формат: +7 777 525 98 85 — отправим ссылку TipTop Pay и точку
                    сбора
                  </span>
                  <input
                    id="book-phone"
                    name="phone"
                    type="tel"
                    required
                    pattern="\+?[0-9][0-9\s\(\)\-]{8,20}"
                    autoComplete="tel"
                    aria-describedby="book-phone-hint"
                    data-error="book-phone-err"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+7 701 000 00 00"
                  />
                  <div id="book-phone-err" className="input-error">
                    <span role="img" aria-label="Ошибка">
                      !
                    </span>{" "}
                    Введите корректный номер телефона с кодом оператора.
                  </div>
                </div>

                {isGroup && (
                  <div className="field-row">
                    <label htmlFor="book-count">
                      Количество участников (свободно {slot.remainingSeats} из{" "}
                      {slot.maxSeats})
                    </label>
                    <select
                      id="book-count"
                      value={ridersCount}
                      onChange={(e) => setRidersCount(Number(e.target.value))}
                    >
                      {Array.from(
                        { length: maxRiders },
                        (_, idx) => idx + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n} чел. ({(n * slot.priceKzt).toLocaleString("ru-RU")}{" "}
                          ₸)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="field-row">
                  <label htmlFor="book-notes">
                    Комментарий (рост, нужен ли подбор проката, возраст ребёнка)
                  </label>
                  <input
                    id="book-notes"
                    name="notes"
                    type="text"
                    maxLength={240}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Нужна помощь с прокатом доски и шлема на Шымбулаке"
                  />
                </div>

                <div className="payment-breakdown-strip">
                  <div>
                    <span>Итого за занятие</span>
                    <strong>{totalKzt.toLocaleString("ru-RU")} ₸</strong>
                  </div>
                  <div>
                    <span>Предоплата 30%</span>
                    <strong className="text-yellow">
                      {prepayKzt.toLocaleString("ru-RU")} ₸
                    </strong>
                  </div>
                  <div>
                    <span>В день занятия (70%)</span>
                    <span>
                      {(totalKzt - prepayKzt).toLocaleString("ru-RU")} ₸
                    </span>
                  </div>
                </div>

                {serverError && (
                  <div className="error-banner" role="alert">
                    {serverError}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-yellow btn-block"
                  disabled={submitting}
                >
                  {submitting
                    ? "Сохраняем запись…"
                    : `Забронировать окно · ${totalKzt.toLocaleString("ru-RU")} ₸`}
                </button>
              </form>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
