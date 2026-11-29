import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import HostedEntrance from "./HostedEntrance";
import { isHostedSpace } from "./hostedSpace";
import "./index.css";
import "./typography.css";
import "./journal.css";
import "./views/MoreView.css";
import { markNativeDocument, setupNativeAppShell } from "./mobileRuntime";

markNativeDocument();
void setupNativeAppShell();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isHostedSpace ? <HostedEntrance /> : <App />}
  </StrictMode>
);
