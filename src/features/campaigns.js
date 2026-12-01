/** Création et gestion des campagnes (espace admin). */
import { $, httpUrl, rid } from "../utils.js";
import { data, session } from "../store.js";
import {
  deleteWhere,
  insert,
  updateWhere,
  uploadCampaignImage,
} from "../db.js";
import { perform } from "../ui/feedback.js";

export function wireCampaigns() {
  $("#addC").onclick = createCampaign;
}

async function createCampaign() {
  if (!session.admin) return;

  const title = $("#cT").value.trim();
  const rate = Number($("#cR").value);
  const budget = Number($("#cB").value);
  const end = $("#cE").value || null;
  const source = $("#cL").value.trim();

  if (!title || !Number.isFinite(rate) || rate <= 0) {
    return alert("Le titre et une rémunération supérieure à zéro sont requis.");
  }
  if (!Number.isInteger(budget) || budget <= 0) {
    return alert("Indique un budget total entier supérieur à zéro.");
  }
  if (end && Number.isNaN(Date.parse(`${end}T23:59:59`))) {
    return alert("La date de fin de campagne est invalide.");
  }
  const safeSource = source ? httpUrl(source) : "";
  if (source && !safeSource) {
    return alert("Le lien du contenu source doit être une URL HTTP ou HTTPS valide.");
  }

  const saved = await perform(async () => {
    const file = $("#cI").files[0];
    const img = file ? await uploadCampaignImage(file) : "";
    await insert("campaigns", {
      id: rid(),
      title,
      sub: $("#cS").value.trim(),
      desc: $("#cD").value.trim(),
      link: safeSource || "",
      img,
      rate,
      budget,
      end,
      boost: $("#cBo").checked,
      status: "active",
      created_at: Date.now(),
    });
    ["cT", "cS", "cD", "cL", "cR", "cB", "cE", "cI"].forEach(
      (id) => ($("#" + id).value = ""),
    );
    $("#cBo").checked = false;
  }, "Campagne publiée.");
  return saved;
}

export async function toggleCampaign(id) {
  if (!session.admin) return;
  const campaign = data.campaigns.find((row) => row.id === id);
  if (!campaign) return;
  await perform(
    () =>
      updateWhere("campaigns", "id", id, {
        status: campaign.status === "closed" ? "active" : "closed",
      }),
    "Statut de la campagne mis à jour.",
  );
}

export async function deleteCampaign(id) {
  if (!session.admin) return;
  const hasHistory =
    data.submissions.some((row) => row.camp_id === id) ||
    data.clips.some((row) => row.camp_id === id);
  if (hasHistory) {
    return alert(
      "Cette campagne a déjà des dépôts : clôture-la plutôt que de la supprimer, pour préserver l’historique des gains.",
    );
  }
  if (!confirm("Supprimer cette campagne ?")) return;
  await perform(
    () => deleteWhere("campaigns", "id", id),
    "Campagne supprimée.",
  );
}

export async function setCampaignImage(id, file) {
  if (!session.admin) return;
  await perform(async () => {
    const img = await uploadCampaignImage(file);
    await updateWhere("campaigns", "id", id, { img });
  }, "Photo enregistrée.");
}
