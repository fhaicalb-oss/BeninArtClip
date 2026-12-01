/** Orchestration du rendu global. */
import { $ } from "../utils.js";
import { session } from "../store.js";
import { setLabel } from "./feedback.js";
import {
  renderAdmin,
  renderCampaigns,
  renderDeposit,
  renderGains,
  renderHome,
  renderRanking,
} from "./pages.js";

export function render() {
  const adminSectionIsOpen = $("#adm").classList.contains("on");
  $("#admBtn").hidden = !session.admin;
  $("#admBtn").textContent = adminSectionIsOpen
    ? "↩ Espace clippeur"
    : "🎛 Espace admin";

  const authBtn = $("#authBtn");
  setLabel(authBtn, session.uid ? "Déconnexion" : "Connexion");
  // Le clic est géré uniquement dans wireAuth pour éviter double action.
  authBtn.removeAttribute("data-go");

  const badge = $("#roleBadge");
  if (badge) {
    badge.textContent = !session.uid
      ? "Visiteur"
      : session.admin
        ? "Espace client"
        : "Espace clippeur";
    badge.dataset.role = !session.uid
      ? "guest"
      : session.admin
        ? "admin"
        : "clipper";
  }

  $("nav").hidden = !session.uid || adminSectionIsOpen;

  renderHome();
  if (session.uid) {
    renderCampaigns();
    renderDeposit();
    renderGains();
    renderRanking();
  }
  if (session.admin) renderAdmin();
}

export { renderDetail } from "./pages.js";
