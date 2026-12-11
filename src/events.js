/** Délégation des clics et changements, puis dispatch vers les fonctionnalités. */
import { $ } from "./utils.js";
import { data, emit, session, ui } from "./store.js";
import { navigate } from "./ui/navigation.js";
import { renderDetail } from "./ui/render.js";
import {
  approveSubmission,
  deleteClip,
  rejectSubmission,
  updateViews,
} from "./features/clips.js";
import {
  setCampaignImage,
  startEditCampaign,
  toggleCampaign,
} from "./features/campaigns.js";
import { recordPayout } from "./features/payouts.js";

const ADMIN_ACTIONS = new Set([
  "ok",
  "no",
  "views",
  "delclip",
  "pay",
  "tog",
  "editc",
]);

function markSeen(id) {
  try {
    const seen = JSON.parse(localStorage.getItem("bap_seen") || "{}");
    const submission = data.submissions.find((row) => row.id === id);
    if (submission) seen[id] = submission.status;
    localStorage.setItem("bap_seen", JSON.stringify(seen));
  } catch {
    /* stockage local indisponible : on ignore */
  }
}

function onClick(event) {
  const target = event.target;

  const adminTab = target.closest("[data-admin-tab]");
  if (adminTab) {
    ui.adminTab = adminTab.dataset.adminTab;
    emit("render");
    return;
  }

  const deposit = target.closest("[data-dep]");
  if (deposit) {
    navigate("dep");
    const select = $("#sCamp");
    if (select) select.value = deposit.dataset.dep;
    return;
  }

  const link = target.closest("[data-go]");
  if (link) {
    event.preventDefault();
    navigate(link.dataset.go);
    return;
  }

  const card = target.closest("[data-d]");
  if (card) {
    renderDetail(card.dataset.d);
    return;
  }

  if (target.dataset.f) {
    ui.filter = target.dataset.f;
    emit("render");
    return;
  }
  if (target.dataset.r) {
    ui.rankBy = target.dataset.r;
    emit("render");
    return;
  }
  if (target.id === "admBtn") {
    navigate($("#adm").classList.contains("on") ? "home" : "adm");
    return;
  }

  const actionNode = target.closest("[data-a]");
  const action = actionNode?.dataset.a;
  const id = actionNode?.dataset.id;
  if (!action) return;

  if (action === "seen") {
    markSeen(id);
    emit("render");
    return;
  }
  if (!session.admin && ADMIN_ACTIONS.has(action)) {
    navigate("home");
    return;
  }

  switch (action) {
    case "ok":
      approveSubmission(id);
      break;
    case "no":
      rejectSubmission(id);
      break;
    case "views":
      updateViews(id);
      break;
    case "delclip":
      deleteClip(id);
      break;
    case "pay":
      recordPayout(id);
      break;
    case "tog":
      toggleCampaign(id);
      break;
    case "editc":
      startEditCampaign(id);
      break;
  }
}

function onChange(event) {
  const input = event.target;
  if (input.dataset?.pc && input.files?.[0]) {
    if (!session.admin) return;
    setCampaignImage(input.dataset.pc, input.files[0]);
    input.value = "";
  }
}

export function wireEvents() {
  document.body.addEventListener("click", onClick);
  document.body.addEventListener("change", onChange);
}
