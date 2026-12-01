/** Petits composants HTML réutilisables. */
import { esc, fc, fv } from "../utils.js";
import {
  backgroundFor,
  budgetLabel,
  daysLeft,
  hueOf,
  spentOf,
  statusTag,
} from "../domain.js";

export function campaignCard(campaign) {
  const hue = hueOf(campaign.title);
  const remaining = daysLeft(campaign);
  const budget = Number(campaign.budget) || 0;
  const spent = spentOf(campaign);
  const percent = budget ? Math.min(100, (spent / budget) * 100) : 0;

  const tags = [
    campaign.boost ? '<span class="tag y">⚡ Boostée</span>' : "",
    remaining === null
      ? ""
      : `<span class="tag">${remaining >= 0 ? "J-" + remaining : "Terminée"}</span>`,
  ]
    .filter(Boolean)
    .join("");

  return `<div class="cc ${campaign.boost ? "bo" : ""}" data-d="${esc(campaign.id)}" style="background:${backgroundFor(campaign, hue)}">
    ${campaign.img ? "" : `<span class="ini">${esc((campaign.title || "?")[0])}</span>`}
    <div class="tg">${tags}</div>
    <h3>${esc(campaign.title)}</h3>
    <p style="color:#ddd">♪ ${esc(campaign.sub || "")}</p>
    <hr>
    <div class="r">
      <div><b>${fc(campaign.rate)}</b><br><small>pour 1 000 vues</small></div>
      <div style="text-align:right"><b style="font-size:20px">${budgetLabel(campaign)}</b><br><small>de budget restant</small></div>
    </div>
    <div class="pg"><i style="width:${percent}%"></i></div>
  </div>`;
}

export function statBlock(label, value, accent = false) {
  return `<div class="st"><b class="${accent ? "a" : ""}">${value}</b><small>${label}</small></div>`;
}

export function submissionRow(submission, campaignTitle) {
  const clip = submission.clip;
  return `<div class="card">
    <div class="row"><b>${esc(campaignTitle)}</b>${statusTag(submission.status)}</div>
    <p class="mu"><a href="${esc(submission.url)}" target="_blank" rel="noopener">${esc(submission.url)}</a></p>
    ${clip ? `<p>${fv(clip.views)} vues · <b>${fc(clip.gain)}</b></p>` : ""}
  </div>`;
}
