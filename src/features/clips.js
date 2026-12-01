/** Dépôt, modération et suivi des vues. */
import { $, httpUrl, rid } from "../utils.js";
import { data, session } from "../store.js";
import { callRpc, insert, updateWhere } from "../db.js";
import { isLive } from "../domain.js";
import { perform } from "../ui/feedback.js";
import { navigate } from "../ui/navigation.js";

export function wireClips() {
  $("#sendC").onclick = submitClip;
}

export async function submitClip() {
  if (!session.uid) return navigate("auth");
  if (!data.clippers.some((row) => row.user_id === session.uid)) {
    alert("Complète d’abord ton profil dans la section Gains.");
    return navigate("gains");
  }

  const url = httpUrl($("#sUrl").value);
  const campId = $("#sCamp").value;
  if (!url) return alert("Colle un lien valide (https://…).");
  if (!data.campaigns.some((campaign) => campaign.id === campId && isLive(campaign))) {
    return alert("Choisis une campagne encore active.");
  }
  const duplicate = data.submissions.some(
    (row) =>
      row.status !== "rejected" && row.url.toLowerCase() === url.toLowerCase(),
  );
  if (duplicate) return alert("Ce lien a déjà été envoyé.");

  await perform(async () => {
    await insert("submissions", {
      id: rid(),
      user_id: session.uid,
      camp_id: campId,
      url,
      status: "pending",
      created_at: Date.now(),
    });
    $("#sUrl").value = "";
    $("#sMsg").textContent = "Clip envoyé ! Il sera modéré rapidement.";
  });
}

export async function approveSubmission(id) {
  const submission = data.submissions.find((row) => row.id === id);
  if (!submission || submission.status !== "pending") return;
  await perform(
    () => callRpc("approve_submission", { p_id: id }),
    "Clip validé.",
  );
}

export async function rejectSubmission(id) {
  await perform(
    () => updateWhere("submissions", "id", id, { status: "rejected" }),
    "Clip refusé.",
  );
}

export async function updateViews(id) {
  const clip = data.clips.find((row) => row.id === id);
  if (!clip) return;
  const views = Number($("#v" + id).value);
  if (!Number.isInteger(views) || views < 0) {
    return alert("Le nombre de vues doit être un entier positif ou nul.");
  }
  /* Contrôle rapide pour l'utilisateur ; la RPC refait le contrôle côté serveur. */
  await perform(
    () => callRpc("set_clip_views", { p_id: id, p_views: views }),
    "Vues enregistrées.",
  );
}

export async function deleteClip(id) {
  if (!confirm("Retirer ce clip ?")) return;
  await perform(() => callRpc("delete_clip", { p_id: id }), "Clip retiré.");
}
