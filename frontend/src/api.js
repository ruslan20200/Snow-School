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

// Automatically measures how many seconds the visitor views each section and where they stop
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
