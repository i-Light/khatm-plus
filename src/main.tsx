import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const wantsOfflineSw =
      localStorage.getItem("quran_tajweed_offline_complete_v1") === "true";

    // Purge any legacy v1/v2 cache buckets immediately
    if (typeof caches !== "undefined") {
      void caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                k === "quran-tajweed-offline-v1" ||
                k === "quran-tajweed-offline-v2" ||
                k === "quran-tajweed-offline-v3" ||
                k === "quran-tajweed-offline-v4"
            )
            .map((k) => caches.delete(k))
        )
      );
    }

    if (!wantsOfflineSw) {
      // Keep normal & remote-tunnel sessions completely free of SW cache traps
      void navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const r of regs) {
          void r.unregister();
        }
      });
      return;
    }

    if (import.meta.env.PROD) {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, {
          updateViaCache: "none",
        })
        .then((reg) => {
          void reg.update();
        })
        .catch(() => {
          // optional
        });
    }
  });
}
