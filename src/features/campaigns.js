/** Création, édition et gestion des campagnes (espace admin). */
import { $, httpUrl, rid } from "../utils.js";
import { data, session } from "../store.js";
import { insert, updateWhere, uploadCampaignImage } from "../db.js";
import { perform } from "../ui/feedback.js";

let editingId = "";

export function wireCampaigns() {
  $("#addC").onclick = createOrUpdateCampaign;
  $("#cancelCampEdit").onclick = cancelCampaignEdit;
}

function formValues() {
  const title = $("#cT").value.trim();
  const rate = Number($("#cR").value);
  const budget = Number($("#cB").value);
  const end = $("#cE").value || null;
  const source = $("#cL").value.trim();

  if (!title || !Number.isFinite(rate) || rate <= 0) {
    alert("Le titre et une rémunération supérieure à zéro sont requis.");
    return null;
  }
  if (!Number.isInteger(budget) || budget <= 0) {
    alert("Indique un budget total entier supérieur à zéro.");
    return null;
  }
  if (end && Number.isNaN(Date.parse(`${end}T23:59:59`))) {
    alert("La date de fin de campagne est invalide.");
    return null;
  }
  const safeSource = source ? httpUrl(source) : "";
  if (source && !safeSource) {
    alert("Le lien du contenu source doit être une URL HTTP ou HTTPS valide.");
    return null;
  }

  return {
    title,
    sub: $("#cS").value.trim(),
    desc: $("#cD").value.trim(),
    link: safeSource,
    rate,
    budget,
    end,
    boost: $("#cBo").checked,
  };
}

function resetForm() {
  editingId = "";
  ["cT", "cS", "cD", "cL", "cR", "cB", "cE", "cI"].forEach(
    (id) => ($("#" + id).value = ""),
  );
  $("#cBo").checked = false;
  $("#campFormTitle").textContent = "Publier une campagne";
  $("#addC").textContent = "Publier la campagne";
  $("#cancelCampEdit").hidden = true;
}

export function cancelCampaignEdit() {
  resetForm();
}

export function startEditCampaign(id) {
  if (!session.admin) return;
  const campaign = data.campaigns.find((row) => row.id === id);
  if (!campaign) return alert("Campagne introuvable.");

  editingId = id;
  $("#cT").value = campaign.title || "";
  $("#cS").value = campaign.sub || "";
  $("#cD").value = campaign.desc || "";
  $("#cL").value = campaign.link || "";
  $("#cR").value = campaign.rate ?? "";
  $("#cB").value = campaign.budget ?? "";
  $("#cE").value = campaign.end || "";
  $("#cBo").checked = Boolean(campaign.boost);
  $("#cI").value = "";
  $("#campFormTitle").textContent = "Modifier la campagne";
  $("#addC").textContent = "Enregistrer les modifications";
  $("#cancelCampEdit").hidden = false;
  $("#cT").focus();
  $("#cT").scrollIntoView({ block: "center", behavior: "smooth" });
}

async function createOrUpdateCampaign() {
  if (!session.admin) return;
  const values = formValues();
  if (!values) return;

  const editing = Boolean(editingId);
  const file = $("#cI").files[0];
  const message = editing
    ? "Campagne mise à jour."
    : "Campagne publiée.";

  const saved = await perform(async () => {
    const patch = { ...values };
    if (file) patch.img = await uploadCampaignImage(file);

    if (editing) {
      await updateWhere("campaigns", "id", editingId, patch);
    } else {
      await insert("campaigns", {
        id: rid(),
        ...patch,
        img: patch.img || "",
        status: "active",
        created_at: Date.now(),
      });
    }
    resetForm();
  }, message);

  return saved;
}

export async function toggleCampaign(id) {
  if (!session.admin) return;
  const campaign = data.campaigns.find((row) => row.id === id);
  if (!campaign) return;
  const label = campaign.status === "closed" ? "Réactiver" : "Clôturer";
  if (!confirm(`${label} la campagne « ${campaign.title} » ?`)) return;

  await perform(
    () =>
      updateWhere("campaigns", "id", id, {
        status: campaign.status === "closed" ? "active" : "closed",
      }),
    "Statut de la campagne mis à jour.",
  );
}

export async function setCampaignImage(id, file) {
  if (!session.admin) return;
  await perform(async () => {
    const img = await uploadCampaignImage(file);
    await updateWhere("campaigns", "id", id, { img });
  }, "Photo enregistrée.");
}
