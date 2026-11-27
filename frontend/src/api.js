export const SCHOOL_WA_NUMBER = "77079401755";
export const SCHOOL_PHONE_DISPLAY = "+7 707 940 17 55";

export function buildWhatsAppUrl(message, number = SCHOOL_WA_NUMBER) {
  const cleanNum = String(number || SCHOOL_WA_NUMBER).replace(/\D/g, "");
  return `https://wa.me/${cleanNum}?text=${encodeURIComponent(message)}`;
}

// Smart KZ phone formatter: handles typing "707...", "8707...", "+7707..." and pasting 10 or 11 digits!
export function formatPhoneInput(raw, prev = "") {
  const str = String(raw || "");
  if (!str) return "";
  if (prev && str.length < prev.length && str.replace(/\D/g, "").length <= 1) {
    return "";
  }
  if (str.trim() === "+" || str.trim() === "+7") {
    return str.trim();
  }

  let sub = "";
  if (str.trim().startsWith("+7")) {
    sub = str.trim().slice(2).replace(/\D/g, "");
  } else {
    const digits = str.replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
      sub = digits.slice(1);
    } else if (digits === "8" && !prev) {
      return "+7 (";
    } else {
      sub = digits;
    }
  }

  sub = sub.slice(0, 10);
  if (!sub) return "";
  const p1 = sub.slice(0, 3);
  const p2 = sub.slice(3, 6);
  const p3 = sub.slice(6, 8);
  const p4 = sub.slice(8, 10);

  let out = `+7 (${p1}`;
  if (sub.length > 3) out += `) ${p2}`;
  if (sub.length > 6) out += `-${p3}`;
  if (sub.length > 8) out += `-${p4}`;
  return out;
}

export function isPhoneComplete(val) {
  const digits = String(val || "").replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

function makeId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);
}

export function getVisitId() {
  let id = sessionStorage.getItem("ass_visit_id");
  if (!id) {
    id = "v-" + makeId();
    sessionStorage.setItem("ass_visit_id", id);
  }
  return id;
}

function detectSource() {
  const ref = document.referrer.toLowerCase();
  if (ref.includes("almaty-travel")) return "almaty-travel.kz";
  if (ref.includes("instagram")) return "Instagram";
  if (ref.includes("google") || ref.includes("yandex")) return "Поиск Google";
  return "Прямой вход";
}

function detectDevice() {
  return window.innerWidth < 768 ? "Mobile" : "Desktop";
}

export function sendTelemetry({
  section = "hero",
  dwellSeconds = 0,
  interacted = false,
  kind = "",
  discipline = "",
  meta = "",
} = {}) {
  if (sessionStorage.getItem("ass_optout") === "1") return;
  const payload = JSON.stringify({
    id: makeId(),
    visitId: getVisitId(),
    source: detectSource(),
    device: detectDevice(),
    section,
    dwellSeconds,
    interacted,
    kind,
    discipline,
    meta,
  });

  if (dwellSeconds > 0 && navigator.sendBeacon) {
    const blob = new Blob([payload], { type: "application/json" });
    navigator.sendBeacon("/api/telemetry", blob);
    return;
  }

  fetch("/api/telemetry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function observeSections() {
  let activeSection = "hero";
  let enteredAt = Date.now();

  const flushDwell = (nextSection) => {
    const elapsed = Math.round((Date.now() - enteredAt) / 1000);
    if (elapsed >= 1) {
      sendTelemetry({
        section: activeSection,
        dwellSeconds: Math.min(45, elapsed),
      });
    }
    activeSection = nextSection;
    enteredAt = Date.now();
  };

  sendTelemetry({ section: "hero", kind: "page_view" });

  const nodes = document.querySelectorAll("[data-track-section]");
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
          const sec = entry.target.getAttribute("data-track-section");
          if (sec && sec !== activeSection) {
            flushDwell(sec);
          }
        }
      }
    },
    { threshold: [0.35, 0.6] }
  );

  nodes.forEach((n) => io.observe(n));

  const onVisChange = () => {
    if (document.visibilityState === "hidden") {
      flushDwell(activeSection);
    } else {
      enteredAt = Date.now();
    }
  };
  document.addEventListener("visibilitychange", onVisChange);

  return () => {
    flushDwell(activeSection);
    io.disconnect();
    document.removeEventListener("visibilitychange", onVisChange);
  };
}

export async function apiRequest(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`/api/${path}`, {
    method,
    headers,
    credentials: "same-origin",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Ошибка запроса (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
