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
  if (!confirm("Valider ce clip et le compter dans les gains du clippeur ?")) {
    return;
  }
  await perform(
    () => callRpc("approve_submission", { p_id: id }),
    "Clip validé.",
  );
}

async function rejectWithAudit(id, reason) {
  try {
    await callRpc("reject_submission", { p_id: id, p_reason: reason });
  } catch (error) {
    const text = error?.message || String(error);
    const missingRpc =
      /could not find the function|function public\.reject_submission|does not exist/i.test(
        text,
      );
    if (!missingRpc) throw error;
    // Compatibilité avec une base où la migration d'audit n'est pas encore appliquée.
    await updateWhere("submissions", "id", id, { status: "rejected" });
  }
}

export async function rejectSubmission(id) {
  const submission = data.submissions.find((row) => row.id === id);
  if (!submission || submission.status !== "pending") return;
  const reason = prompt("Motif du refus (affiché dans l’historique) :", "");
  if (reason === null) return;
  await perform(
    () => rejectWithAudit(id, reason.trim()),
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
  if (views === Number(clip.views || 0)) return;
  if (!confirm(`Enregistrer ${views.toLocaleString("fr-FR")} vues pour ce clip ?`)) {
    return;
  }
  /* Contrôle rapide pour l'utilisateur ; la RPC refait le contrôle côté serveur. */
  await perform(
    () => callRpc("set_clip_views", { p_id: id, p_views: views }),
    "Vues enregistrées.",
  );
}

export async function deleteClip(id) {
  const clip = data.clips.find((row) => row.id === id);
  if (!clip) return;
  if (
    !confirm(
      "Retirer définitivement ce clip validé ?\n\nSes gains seront annulés et le dépôt repassera en « refusé ». Cette action est tracée dans le journal d’administration.",
    )
  ) {
    return;
  }
  await perform(() => callRpc("delete_clip", { p_id: id }), "Clip retiré.");
}
