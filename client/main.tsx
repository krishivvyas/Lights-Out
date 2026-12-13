import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { cloud } from "./profile/cloud";
import "./index.css";

// offline Practice + "Add to Home Screen" (production only: in development it would serve stale files)
if (import.meta.env.PROD && "serviceWorker" in navigator)
  addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => { /* private mode etc. */ }));

// signed in before (or just back from Google)? keep progress in step with the account
void cloud.init();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
