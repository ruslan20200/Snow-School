import React, { useEffect, useRef, useState } from "react";
import { formatPhoneInput, isPhoneComplete, SCHOOL_PHONE_DISPLAY } from "./api.js";

export function BookingModal({
  slot,
  currentUser,
  navigate,
  defaultRiders = 1,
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

  const totalKzt = slot
    ? slot.format === "group"
      ? slot.priceKzt * ridersCount
      : slot.priceKzt
    : 0;
  const prepayKzt = Math.round(totalKzt * 0.3);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError("");
    if (riderName.trim().length < 2) {
      setServerError("Укажите ваше имя (минимум 2 буквы)");
      return;
    }
    if (!isPhoneComplete(phone)) {
      setServerError("Введите 10 цифр телефона — например: 707 940 17 55");
      return;
    }

    setSubmitting(true);
    try {
      const resp = await onBooked({
        slotId: slot.id,
        riderName: riderName.trim(),
        phone,
        ridersCount,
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
                    ? `Заявка ${result.booking.code} закреплена`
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

            {!currentUser ? (
              <div className="booking-confirmed">
                <p className="confirm-lead">
                  Запись на занятия доступна только для зарегистрированных
                  пользователей — чтобы пропуск сохранился в вашем личном кабинете
                  и вы могли переносить время без звонков.
                </p>
                <div className="slot-info-bar" style={{ marginBottom: "16px" }}>
                  <span>
                    {slot.dateLabel}, <strong>{slot.timeLabel}</strong>
                  </span>
                  <span>
                    {slot.priceKzt.toLocaleString("ru-RU")} ₸ ({slot.pricingUnit})
                  </span>
                </div>
                <div className="dialog-footer-btns">
                  <button
                    type="button"
                    className="btn btn-yellow"
                    onClick={() => {
                      dialogRef.current?.close();
                      sessionStorage.setItem("snow_return_to", "/#schedule");
                      navigate?.("/login");
                    }}
                  >
                    Войти / Зарегистрироваться
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => dialogRef.current?.close()}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : result ? (
              <div className="booking-confirmed">
                <p className="confirm-lead">
                  Окно сохранено в расписании школы (и в вашем личном кабинете,
                  где дату можно переносить). Отправьте готовую карточку в
                  WhatsApp для получения счёта TipTop Pay (30%):
                </p>

                <div className="confirm-grid">
                  <div>
                    <span>Номер пропуска</span>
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
                    Подтвердить в WhatsApp ({SCHOOL_PHONE_DISPLAY})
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
              <form className="clean-form" onSubmit={handleSubmit}>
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
                  <input
                    id="book-name"
                    name="name"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={riderName}
                    onChange={(e) => setRiderName(e.target.value)}
                    placeholder="Арман"
                  />
                </div>

                <div className="field-row">
                  <label htmlFor="book-phone">Телефон / WhatsApp *</label>
                  <span id="book-phone-hint" className="input-hint">
                    Просто введите цифры номера — +7 и скобки подставятся сами
                  </span>
                  <input
                    id="book-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    aria-describedby="book-phone-hint"
                    value={phone}
                    onChange={(e) =>
                      setPhone(formatPhoneInput(e.target.value, phone))
                    }
                    placeholder="707 940 17 55"
                  />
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
                    placeholder="Нужна помощь с прокатом доски и шлема"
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
