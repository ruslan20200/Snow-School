import React, { useState } from "react";
import { buildWhatsAppUrl, SCHOOL_PHONE_DISPLAY, sendTelemetry } from "./api.js";

const QUICK_TOPICS = [
  {
    label: "Подобрать свою дату и время",
    text: "Здравствуйте! Пишу с сайта Almaty Snowboard School. Хочу согласовать свою дату и время занятия с инструктором.",
  },
  {
    label: "Индивидуальный или групповой урок",
    text: "Здравствуйте! Подскажите, пожалуйста, по записи на урок (сноуборд / горные лыжи) и свободным инструкторам.",
  },
  {
    label: "Детская тренировка (с 5 лет)",
    text: "Здравствуйте! Хочу записать ребёнка на занятие с инструктором (возраст от 5 лет). Какое время лучше выбрать?",
  },
  {
    label: "Нужна помощь с прокатом / экипировкой",
    text: "Здравствуйте! Планируем урок у вас в школе, нужна подсказка по прокату снаряжения и точке встречи на курорте.",
  },
  {
    label: "Возник вопрос / проблема на сайте",
    text: "Здравствуйте! Пишу с сайта Almaty Snowboard School — нужна быстрая помощь администратора.",
  },
];

export function FloatingWhatsApp({ whatsappNumber }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="floating-wa-root">
      {open && (
        <div className="floating-wa-card" role="dialog" aria-label="Быстрая связь в WhatsApp">
          <div className="floating-wa-head">
            <div>
              <strong>Связь со школой в 1 клик</strong>
              <span>WhatsApp · {SCHOOL_PHONE_DISPLAY}</span>
            </div>
            <button
              type="button"
              className="wa-close-btn"
              onClick={() => setOpen(false)}
              aria-label="Свернуть окно WhatsApp"
            >
              ✕
            </button>
          </div>
          <p className="floating-wa-sub">
            Выберите тему — откроется чат с уже готовым сообщением:
          </p>
          <div className="floating-wa-topics">
            {QUICK_TOPICS.map((t) => (
              <a
                key={t.label}
                href={buildWhatsAppUrl(t.text, whatsappNumber)}
                target="_blank"
                rel="noreferrer"
                className="wa-topic-link"
                onClick={() => {
                  sendTelemetry({
                    section: "hero",
                    interacted: true,
                    kind: "whatsapp_floating",
                    meta: t.label,
                  });
                  setOpen(false);
                }}
              >
                <span>{t.label}</span>
                <span aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        className="floating-wa-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.97-.31-1.67-.61-2.94-1.27-4.86-4.23-5.01-4.43-.15-.2-1.2-1.59-1.2-3.04 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37.2 0 .4.01.57.01.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.12.07.72-.17 1.4z" />
        </svg>
        <span>WhatsApp</span>
      </button>
    </div>
  );
}
