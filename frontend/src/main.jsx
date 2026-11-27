import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/golos-text";
import "./styles.css";
import { apiRequest } from "./api.js";
import { HomePage } from "./App.jsx";
import { AuthPage, AccountPage } from "./AuthPage.jsx";
import { Dispatch } from "./Dispatch.jsx";
import { AdminPanel } from "./AdminPanel.jsx";

function RouterApp() {
  const [route, setRoute] = useState(
    () => window.location.pathname.replace(/\/+$/, "") || "/"
  );
  const [currentUser, setCurrentUser] = useState(undefined);

  useEffect(() => {
    apiRequest("auth/me")
      .then((res) => setCurrentUser(res.user || null))
      .catch(() => setCurrentUser(null));

    const onPop = () => {
      setRoute(window.location.pathname.replace(/\/+$/, "") || "/");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function navigate(to) {
    const [pathname, hash] = to.split("#");
    const cleanPath = pathname.replace(/\/+$/, "") || "/";
    window.history.pushState({}, "", to);
    setRoute(cleanPath);
    if (hash) {
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      window.scrollTo(0, 0);
    }
  }

  if (currentUser === undefined) {
    return (
      <div className="center-state">Загрузка Almaty Snowboard School…</div>
    );
  }

  if (route === "/login") {
    return (
      <AuthPage
        currentUser={currentUser}
        onAuthSuccess={(u) => setCurrentUser(u)}
        navigate={navigate}
      />
    );
  }

  if (route === "/account") {
    return (
      <AccountPage
        currentUser={currentUser}
        onLogout={() => setCurrentUser(null)}
        navigate={navigate}
      />
    );
  }

  if (route === "/dispatch") {
    return (
      <Dispatch
        currentUser={currentUser}
        onLogout={() => setCurrentUser(null)}
        navigate={navigate}
      />
    );
  }

  if (route === "/admin") {
    return (
      <AdminPanel
        currentUser={currentUser}
        onLogout={() => setCurrentUser(null)}
        navigate={navigate}
      />
    );
  }

  return <HomePage currentUser={currentUser} navigate={navigate} />;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RouterApp />
  </React.StrictMode>
);
