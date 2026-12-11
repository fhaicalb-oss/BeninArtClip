/** Rendu de chaque section. Les données viennent du store, jamais du DOM. */
import {
  $,
  $$,
  dateFr,
  dateTimeFr,
  esc,
  fc,
  fv,
  httpUrl,
  timeOf,
} from "../utils.js";
import { data, session, ui } from "../store.js";
import { MIN_PAYOUT } from "../config.js";
import {
  actorName,
  backgroundFor,
  clipperName,
  daysLeft,
  findCampaign,
  gainOf,
  hueOf,
  isLive,
  payOf,
  spentOf,
  statsFor,
  statusTag,
} from "../domain.js";
import { campaignCard, statBlock, submissionRow } from "./components.js";
import { navigate } from "./navigation.js";

const readSeen = () => {
  try {
    return JSON.parse(localStorage.getItem("bap_seen") || "{}");
  } catch {
    return {};
  }
};

/** Préserve les valeurs en cours de saisie avant un re-render Realtime. */
const draftValues = (selector) =>
  new Map($$(selector).map((input) => [input.id, input.value]));

const walletEmpty = (message) => `<p class="mu">${message}</p>`;

export function renderHome() {
  const me = data.clippers.find((row) => row.user_id === session.uid);
  const stats = statsFor(session.uid ?? "-");

  $("#hi").textContent = "Salut" + (me ? " " + me.name : "") + ".";
  $("#needP").hidden = !(session.uid && !me);
  $("#hBal").textContent = fc(stats.balance);
  $("#hPg").style.width =
    Math.min(100, (Math.max(0, stats.balance) / MIN_PAYOUT) * 100) + "%";
  $("#hMin").textContent =
    stats.balance >= MIN_PAYOUT
      ? "Tu peux être payé ! Contacte l’admin."
      : `Encore ${fc(MIN_PAYOUT - Math.max(0, stats.balance))} avant ton premier versement`;
  $("#hTot").textContent = fc(stats.earned);

  /* Accueil public : vitrine uniquement. L'espace détaillé apparaît après connexion. */
  const logged = Boolean(session.uid);
  $("#how").hidden = !logged || stats.clips > 0;
  $("#hPg").parentElement.hidden = !logged;
  $("#hMin").hidden = !logged;
  $("#hTot").parentElement.hidden = !logged;
  $("#spark").closest("svg").hidden = !logged;
  $("#homeCampsHead").hidden = !logged;
  $("#hCamps").hidden = !logged;
  $("#home .cta[data-go=dep]").hidden = !logged;
  $("#guestCta").hidden = logged;

  const seen = readSeen();
  $("#notif").innerHTML = logged
    ? data.submissions
        .filter(
          (row) =>
            row.user_id === session.uid &&
            row.status !== "pending" &&
            seen[row.id] !== row.status,
        )
        .map(
          (row) =>
            `<div class="card hl row"><span>${row.status === "approved" ? "✅" : "❌"} Ton clip <b>${esc(findCampaign(row.camp_id)?.title || "campagne indisponible")}</b> ${row.status === "approved" ? "a été validé !" : "a été refusé."}</span><button class="b sm s" data-a="seen" data-id="${esc(row.id)}">OK</button></div>`,
        )
        .join("")
    : "";

  const points = data.clips
    .filter((clip) => clip.user_id === session.uid)
    .sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
  let cumulative = 0;
  const series = points.map((clip) => (cumulative += gainOf(clip)));
  const peak = Math.max(series[series.length - 1] || 0, 1);
  $("#spark").innerHTML =
    logged && series.length > 1
      ? `<polyline fill="none" stroke="var(--ac)" stroke-width="2" vector-effect="non-scaling-stroke" points="${series.map((value, index) => `${(index / (series.length - 1)) * 100},${38 - (value / peak) * 34}`).join(" ")}"/>`
      : "";

  const current = data.campaigns.filter(isLive);
  if (logged) {
    $("#hCamps").innerHTML =
      current.slice(0, 3).map(campaignCard).join("") ||
      walletEmpty("Aucune campagne active pour l’instant.");
  }
  const pool = current.reduce(
    (sum, campaign) => sum + Math.max(0, (Number(campaign.budget) || 0) - spentOf(campaign)),
    0,
  );
  $("#cSub").textContent = `${current.length} ouverte(s) · jusqu’à ${fc(pool)} à prendre`;
}

export function renderCampaigns() {
  $$("#chips button").forEach((button) =>
    button.classList.toggle("on", button.dataset.f === ui.filter),
  );
  const visible = data.campaigns.filter((campaign) => {
    if (ui.filter === "cur") return isLive(campaign);
    if (ui.filter === "boost") return isLive(campaign) && campaign.boost;
    return !isLive(campaign);
  });
  $("#campList").innerHTML =
    visible.map(campaignCard).join("") || walletEmpty("Rien ici pour le moment.");
}

export function renderDeposit() {
  const current = data.campaigns.filter(isLive);
  const keep = $("#sCamp").value;
  $("#sCamp").innerHTML = current
    .map(
      (campaign) =>
        `<option value="${esc(campaign.id)}">${esc(campaign.title)} – ${esc(campaign.sub || "")}</option>`,
    )
    .join("");
  if (keep && current.some((campaign) => campaign.id === keep)) {
    $("#sCamp").value = keep;
  }

  const clipsById = new Map(data.clips.map((clip) => [clip.id, clip]));
  $("#myClips").innerHTML =
    data.submissions
      .filter((row) => row.user_id === session.uid)
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
      .map((row) => {
        const clip = clipsById.get(row.id);
        return submissionRow(
          {
            ...row,
            clip: clip ? { views: clip.views, gain: gainOf(clip) } : null,
          },
          findCampaign(row.camp_id)?.title || "(campagne indisponible)",
        );
      })
      .join("") || walletEmpty("Tu n’as encore soumis aucun clip.");
}

export function renderGains() {
  const stats = statsFor(session.uid ?? "-");
  $("#gBal").textContent = fc(stats.balance);
  $("#gTot").textContent = fc(stats.earned);
  $("#gPaid").textContent = fc(stats.paid);
  $("#gViews").textContent = fv(stats.views) + " · " + stats.clips;

  $("#payHist").innerHTML =
    data.payouts
      .filter((row) => row.user_id === session.uid)
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
      .map(
        (row) =>
          `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--bd)"><span class="mu">${dateFr(row.created_at)}</span><b>${fc(row.amount)}</b></div>`,
      )
      .join("") || walletEmpty("Aucun paiement pour l’instant.");

  const me = data.clippers.find((row) => row.user_id === session.uid);
  const focused = document.activeElement?.id;
  if (me && focused !== "pName" && focused !== "pPay") {
    $("#pName").value = me.name || "";
    $("#pPay").value = payOf(session.uid);
  } else if (!me && session.email && !$("#pName").value) {
    $("#pName").value = session.email.split("@")[0].slice(0, 30);
  }
}

export function renderRanking() {
  $$("#rchips button").forEach((button) =>
    button.classList.toggle("on", button.dataset.r === ui.rankBy),
  );
  const rows = data.clippers
    .map((row) => ({
      id: row.user_id,
      name: row.name || "Clippeur",
      ...statsFor(row.user_id),
    }))
    .filter((row) => row.views > 0 || row.earned > 0)
    .sort((a, b) =>
      ui.rankBy === "g" ? b.earned - a.earned : b.views - a.views,
    );
  const value = (row) => (ui.rankBy === "g" ? fc(row.earned) : fv(row.views));

  $("#rSub").textContent = `${rows.length} clippeurs classés`;
  const myIndex = rows.findIndex((row) => row.id === session.uid);
  $("#rMe").hidden = myIndex < 0;
  if (myIndex >= 0) {
    const next = rows[myIndex - 1];
    $("#rMe").innerHTML = `<div class="n">#${myIndex + 1}</div><div>
      <b>Toi, ${value(rows[myIndex])}${ui.rankBy === "g" ? "" : " vues"}</b>
      <p class="mu">${next ? `Plus que ${ui.rankBy === "g" ? fc(next.earned - rows[myIndex].earned) : fv(next.views - rows[myIndex].views) + " vues"} pour passer ${esc(next.name)}.` : "Tu es en tête ! 👑"}</p>
    </div>`;
  }

  $("#pod").innerHTML = [1, 0, 2]
    .map((index) => {
      const row = rows[index];
      return row
        ? `<div class="p${index + 1}"><div class="av">${esc((row.name || "?").slice(0, 2).toUpperCase())}</div><b>${esc(row.name)}</b><p class="mu">${value(row)}</p><div class="bl">${index + 1}</div></div>`
        : "";
    })
    .filter(Boolean)
    .join("");

  $("#topList").innerHTML = rows
    .slice(3)
    .map(
      (row, index) =>
        `<div class="card rk ${row.id === session.uid ? "hl" : ""}"><span class="n">${index + 4}</span><div class="av">${esc((row.name || "?").slice(0, 2).toUpperCase())}</div><div style="flex:1"><b>${esc(row.name)}</b><div class="mu">${row.clips} clips</div></div><b>${value(row)}</b></div>`,
    )
    .join("");
}

const ADMIN_TABS = ["moderation", "campaigns", "clips", "payouts", "stats"];

const timeOrCreated = (row) => timeOf(row.created_at);

const actionLabel = (action) =>
  ({
    submission_approved: "Dépôt validé",
    submission_rejected: "Dépôt refusé",
    clip_views_changed: "Vues modifiées",
    clip_removed: "Clip retiré",
    payout_recorded: "Paiement enregistré",
  })[action] || action;

function detailLine(details) {
  if (!details) return "";
  if (typeof details === "string") return details;
  return Object.entries(details)
    .map(([key, value]) => {
      const text =
        value && typeof value === "object" ? JSON.stringify(value) : String(value);
      return `${key} : ${text}`;
    })
    .join(" · ");
}

export function renderAdmin() {
  if (!ADMIN_TABS.includes(ui.adminTab)) ui.adminTab = "moderation";

  /* Les champs de l'admin sont régénérés : on conserve ce qui est en cours de saisie. */
  const viewDrafts = draftValues("#clipList input[type=number]");
  const payDrafts = draftValues("#payList input[type=number]");

  $$("[data-admin-tab]").forEach((button) => {
    const active = button.dataset.adminTab === ui.adminTab;
    button.classList.toggle("on", active);
    button.setAttribute("aria-selected", String(active));
    button.setAttribute("aria-controls", `admin-panel-${button.dataset.adminTab}`);
  });
  $$(".admin-panel").forEach((panel) => {
    panel.hidden = panel.id !== `admin-panel-${ui.adminTab}`;
  });

  const pending = data.submissions.filter((row) => row.status === "pending");
  $("#nPend").textContent = pending.length;

  const totalViews = data.clips.reduce(
    (sum, clip) => sum + (Number(clip.views) || 0),
    0,
  );
  const totalEarned = data.clips.reduce((sum, clip) => sum + gainOf(clip), 0);
  const totalPaid = data.payouts.reduce(
    (sum, row) => sum + (Number(row.amount) || 0),
    0,
  );
  $("#admStats").innerHTML =
    statBlock("clippeurs", data.clippers.length) +
    statBlock("clips validés", data.clips.length) +
    statBlock("vues totales", fv(totalViews)) +
    statBlock("revenus dus", fc(totalEarned)) +
    statBlock("déjà payé", fc(totalPaid)) +
    statBlock("reste à payer", fc(totalEarned - totalPaid), true);

  $("#modList").innerHTML =
    pending
      .map(
        (row) =>
          `<div class="card"><div class="row"><b>${esc(clipperName(row.user_id))}</b><span class="mu">${esc(findCampaign(row.camp_id)?.title || "campagne indisponible")}</span></div><p><a href="${esc(row.url)}" target="_blank" rel="noopener">${esc(row.url)}</a></p><button class="b sm" data-a="ok" data-id="${esc(row.id)}">Valider</button> <button class="b sm d" data-a="no" data-id="${esc(row.id)}">Refuser</button></div>`,
      )
      .join("") || walletEmpty("Rien à modérer. 🎉");

  const moderated = data.submissions
    .filter((row) => row.status !== "pending")
    .slice()
    .sort(
      (a, b) =>
        (timeOf(b.reviewed_at) || timeOrCreated(b)) -
        (timeOf(a.reviewed_at) || timeOrCreated(a)),
    );
  $("#modHistory").innerHTML =
    moderated
      .map((row) => {
        const note = row.review_note
          ? `<p class="mu">Motif : ${esc(row.review_note)}</p>`
          : "";
        return `<div class="card"><div class="row"><b>${esc(clipperName(row.user_id))}</b>${statusTag(row.status)}</div><p class="mu">${esc(findCampaign(row.camp_id)?.title || "campagne indisponible")} · ${dateTimeFr(row.reviewed_at || row.created_at)} · par ${esc(actorName(row.reviewed_by))}</p>${note}<p class="mu"><a href="${esc(row.url)}" target="_blank" rel="noopener">Voir le clip</a></p></div>`;
      })
      .join("") || walletEmpty("Aucune décision de modération pour l’instant.");

  $("#clipList").innerHTML =
    data.clips
      .map((clip) => {
        const inputId = `v${clip.id}`;
        return `<div class="card"><div class="row"><b>${esc(clipperName(clip.user_id))}</b><span class="mu">${esc(findCampaign(clip.camp_id)?.title || "campagne indisponible")}</span></div><p class="mu"><a href="${esc(clip.url)}" target="_blank" rel="noopener">${esc(clip.url)}</a></p><div class="row"><input type="number" min="0" step="1" value="${esc(viewDrafts.get(inputId) ?? clip.views ?? 0)}" id="${esc(inputId)}" style="width:130px;margin:0"><b>${fc(gainOf(clip))}</b><span><button class="b sm" data-a="views" data-id="${esc(clip.id)}">OK</button> <button class="b sm d" data-a="delclip" data-id="${esc(clip.id)}">Retirer…</button></span></div></div>`;
      })
      .join("") || walletEmpty("Aucun clip validé.");

  $("#payList").innerHTML = data.clippers
    .map((clipper) => {
      const stats = statsFor(clipper.user_id);
      const inputId = `p${clipper.user_id}`;
      return `<div class="card"><div class="row"><b>${esc(clipper.name || "Clippeur")}</b><span class="mu">MoMo : ${esc(payOf(clipper.user_id) || "non renseigné")}</span></div><p>Gagné ${fc(stats.earned)} · Payé ${fc(stats.paid)} · <b>Solde ${fc(stats.balance)}</b></p><div class="row"><input type="number" min="1" step="1" max="${Math.max(0, Math.floor(stats.balance))}" id="${esc(inputId)}" placeholder="Montant payé" value="${esc(payDrafts.get(inputId) ?? "")}" style="width:150px;margin:0"><button class="b sm" data-a="pay" data-id="${esc(clipper.user_id)}">Enregistrer le paiement</button></div></div>`;
    })
    .join("");

  const payments = data.payouts
    .slice()
    .sort((a, b) => timeOrCreated(b) - timeOrCreated(a));
  $("#payHistory").innerHTML =
    payments
      .map(
        (row) =>
          `<div class="card row"><span><b>${esc(clipperName(row.user_id))}</b><div class="mu">${dateTimeFr(row.created_at)} · par ${esc(actorName(row.admin_id))}</div></span><b>${fc(row.amount)}</b></div>`,
      )
      .join("") || walletEmpty("Aucun paiement enregistré.");

  const logs = (data.adminLog || [])
    .slice()
    .sort((a, b) => timeOrCreated(b) - timeOrCreated(a));
  $("#auditLog").innerHTML =
    logs
      .map((row) => {
        const details = detailLine(row.details);
        return `<div class="card"><div class="row"><b>${esc(actionLabel(row.action))}</b><span class="mu">${dateTimeFr(row.created_at)}</span></div><p class="mu">Par ${esc(actorName(row.actor))}${row.target ? ` · cible ${esc(row.target)}` : ""}</p>${details ? `<p class="mu">${esc(details)}</p>` : ""}</div>`;
      })
      .join("") || walletEmpty("Aucune action tracée pour l’instant.");

  $("#admCamps").innerHTML =
    data.campaigns
      .map(
        (campaign) =>
          `<div class="card row"><span><b>${esc(campaign.title)}</b> ${isLive(campaign) ? '<span class="tag ok">Active</span>' : '<span class="tag no">Clôturée</span>'}</span><span class="admin-camp-actions"><label class="b sm s" style="display:inline-block;cursor:pointer">📷<input type="file" accept="image/*" data-pc="${esc(campaign.id)}" hidden></label> <button class="b sm s" data-a="editc" data-id="${esc(campaign.id)}">Modifier</button> <button class="b sm s" data-a="tog" data-id="${esc(campaign.id)}">${campaign.status === "closed" ? "Réactiver" : "Clôturer"}</button></span></div>`,
      )
      .join("") || walletEmpty("Aucune campagne.");
}

export function renderDetail(id) {
  const campaign = findCampaign(id);
  if (!campaign) return;

  const clips = data.clips.filter((clip) => clip.camp_id === id);
  const byUser = {};
  clips.forEach((clip) => {
    byUser[clip.user_id] = (byUser[clip.user_id] || 0) + (Number(clip.views) || 0);
  });
  const ranked = Object.keys(byUser).sort((a, b) => byUser[b] - byUser[a]);
  const myRank = ranked.indexOf(session.uid);
  const myGain = clips
    .filter((clip) => clip.user_id === session.uid)
    .reduce((sum, clip) => sum + gainOf(clip), 0);

  const budget = Number(campaign.budget) || 0;
  const spent = spentOf(campaign);
  const percent = budget ? Math.min(100, (spent / budget) * 100) : 0;
  const remaining = daysLeft(campaign);
  const source = httpUrl(campaign.link);
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    `Gagne de l’argent en clippant « ${campaign.title} » sur BéninArtclip : ${fc(campaign.rate)} pour 1 000 vues !`,
  )}`;

  $("#det").innerHTML = `<p><a href="#" data-go="camps" style="text-decoration:none">‹ Retour</a></p>
  <div class="hero" style="background:${backgroundFor(campaign, hueOf(campaign.title))}">
    ${remaining === null ? "" : `<span class="tag">${remaining >= 0 ? "J-" + remaining : "Terminée"}</span>`}
    <h1>${esc(campaign.title)}</h1><p>${esc(campaign.sub || "")}</p>
  </div>
  <div class="card hl"><b>Prêt à clipper ?</b><p class="mu">Crée ton clip, publie-le puis dépose le lien.</p><button class="cta" data-dep="${esc(campaign.id)}" style="margin-bottom:0">Déposer un clip</button></div>
  <div class="grid">${statBlock("pour 1 000 vues", fc(campaign.rate))}${statBlock("clippeurs", ranked.length)}${statBlock("ton rang", myRank >= 0 ? "#" + (myRank + 1) : "–")}${statBlock("gagné ici", fc(myGain), true)}</div>
  <div class="card"><div class="row"><b>Avancement de la campagne</b><b>${Math.round(percent)} %</b></div><div class="pg"><i style="width:${percent}%"></i></div><p class="mu">Il reste environ ${fc(Math.max(0, budget - spent))} à gagner</p></div>
  <div class="card"><span class="eb">🔥 Le brief</span><h3 style="margin-top:8px">${esc(campaign.title)} – ${esc(campaign.sub || "")}</h3><p style="white-space:pre-wrap">${esc(campaign.desc || "Pas de consignes particulières.")}</p><p><a href="${esc(whatsapp)}" target="_blank" rel="noopener">Partager sur WhatsApp ›</a></p>${source ? `<p><a href="${esc(source)}" target="_blank" rel="noopener">Contenu source ›</a></p>` : ""}</div>`;

  navigate("det");
}
