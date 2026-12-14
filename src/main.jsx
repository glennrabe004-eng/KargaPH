import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// Capture PWA beforeinstallprompt globally BEFORE Auth/Home mounts so it is never missed
window.__kargaphInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__kargaphInstallPrompt = e;
  window.dispatchEvent(new Event("kargaph-install-ready"));
});
window.addEventListener("appinstalled", () => {
  window.__kargaphInstallPrompt = null;
  window.dispatchEvent(new Event("kargaph-app-installed"));
});

createRoot(document.getElementById("root")).render(<App />);

// Register PWA Service Worker reliably
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  const registerSW = () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  };
  if (document.readyState === "complete") {
    registerSW();
  } else {
    window.addEventListener("load", registerSW);
  }
}
