/** Navigation par sections et redirections après authentification. */
import { $, $$ } from "../utils.js";
import { session, ui } from "../store.js";

const PUBLIC = new Set(["home", "auth", "pw"]);
const ADMIN_ONLY = new Set(["adm"]);

/** Les pages privées ne sont accessibles qu'une fois connecté. */
export function navigate(target) {
  if (target === "auth") ui.pendingDestination = "home";

  if (ADMIN_ONLY.has(target) && !session.admin) target = "home";
  if (!PUBLIC.has(target) && !ADMIN_ONLY.has(target) && !session.uid) {
    ui.pendingDestination = target;
    target = "auth";
  } else if (target !== "auth") {
    ui.pendingDestination = "home";
  }

  $$("main > section").forEach((section) =>
    section.classList.toggle("on", section.id === target),
  );
  const navTarget = target === "det" ? "camps" : target;
  $$("#nav button").forEach((button) =>
    button.classList.toggle("on", button.dataset.go === navTarget),
  );
  $("nav").hidden = !session.uid || target === "adm";
  document.body.classList.toggle("admin-space", target === "adm");
  window.scrollTo(0, 0);
}

/** Redirection après connexion/inscription. */
export function goAfterAuth() {
  const destination = ui.pendingDestination || "home";
  ui.pendingDestination = "home";
  navigate(destination);
}
