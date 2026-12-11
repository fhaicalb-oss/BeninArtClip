/** Règles métier pures, calculées à partir du store. */
import { fc, esc } from "./utils.js";
import { data } from "./store.js";

export const findCampaign = (id) =>
  data.campaigns.find((campaign) => campaign.id === id) ?? null;

export const rateOf = (id) => Number(findCampaign(id)?.rate) || 0;

export const gainOf = (clip) =>
  ((Number(clip.views) || 0) / 1000) * rateOf(clip.camp_id);

export const spentOf = (campaign) =>
  data.clips
    .filter((clip) => clip.camp_id === campaign.id)
    .reduce((total, clip) => total + gainOf(clip), 0);

/** Date de fin incluse dans le décompte (fin de journée locale). */
export const daysLeft = (campaign) => {
  if (!campaign.end) return null;
  const end = new Date(`${campaign.end}T23:59:59`);
  return Math.ceil((end.getTime() - Date.now()) / 86400000);
};

export const isLive = (campaign) => {
  const remaining = daysLeft(campaign);
  return (
    campaign.status !== "closed" &&
    (remaining === null || remaining >= 0) &&
    (!campaign.budget || spentOf(campaign) < Number(campaign.budget))
  );
};

export const statsFor = (userId) => {
  const mine = data.clips.filter((clip) => clip.user_id === userId);
  const views = mine.reduce((sum, clip) => sum + (Number(clip.views) || 0), 0);
  const earned = mine.reduce((sum, clip) => sum + gainOf(clip), 0);
  const paid = data.payouts
    .filter((row) => row.user_id === userId)
    .reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  return { views, earned, paid, clips: mine.length, balance: earned - paid };
};

export const clipperName = (userId) =>
  data.clippers.find((row) => row.user_id === userId)?.name || "Clippeur";

/** Nom lisible pour un admin qui n'a pas forcément de profil clippeur. */
export const actorName = (userId) => {
  if (!userId) return "—";
  return data.clippers.find((row) => row.user_id === userId)?.name || "Admin";
};

export const payOf = (userId) =>
  data.payinfo.find((row) => row.user_id === userId)?.pay || "";

export const initials = (name) => (name || "?").slice(0, 2).toUpperCase();

export const statusTag = (status) => {
  const label =
    status === "approved" ? "Validé" : status === "rejected" ? "Refusé" : "En attente";
  const tone =
    status === "approved" ? "ok" : status === "rejected" ? "no" : "w";
  return `<span class="tag ${tone}">${label}</span>`;
};

/** Dégradé de fond d'une campagne, avec URL validée pour éviter l'injection CSS. */
export const backgroundFor = (campaign, hue) => {
  const image = httpImageUrl(campaign.img);
  return image
    ? `linear-gradient(180deg,rgba(0,0,0,.05) 30%,rgba(0,0,0,.82)),url("${image}") center/cover`
    : `linear-gradient(160deg,hsl(${hue} 40% 30%),hsl(${hue} 30% 8%))`;
};

/** Seules les URLs http(s) sont acceptées dans un `url(...)` CSS. */
function httpImageUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export const hueOf = (title) =>
  [...String(title || "")].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;

export const budgetLabel = (campaign) =>
  fc(Math.max(0, (Number(campaign.budget) || 0) - spentOf(campaign)));

export { esc };
