/** Profil clippeur et enregistrement des paiements. */
import { $ } from "../utils.js";
import { session } from "../store.js";
import { callRpc, upsert } from "../db.js";
import { clipperName, statsFor } from "../domain.js";
import { perform } from "../ui/feedback.js";
import { navigate } from "../ui/navigation.js";

export function wirePayouts() {
  $("#saveP").onclick = saveProfile;
}

export async function saveProfile() {
  if (!session.uid) return navigate("auth");
  const name = $("#pName").value.trim();
  if (!name) return alert("Choisis un pseudo.");
  if (name.length > 30) return alert("Le pseudo doit contenir 30 caractères maximum.");

  await perform(async () => {
    await upsert("clippers", { user_id: session.uid, name });
    await upsert("payinfo", { user_id: session.uid, pay: $("#pPay").value.trim() });
    $("#profileMsg").textContent =
      "Profil enregistré. Ton espace clippeur est prêt.";
  });
}

export async function recordPayout(userId) {
  const amount = Number($("#p" + userId).value);
  if (!Number.isInteger(amount) || amount <= 0) {
    return alert("Saisis un montant entier supérieur à zéro.");
  }
  const stats = statsFor(userId);
  if (amount > stats.balance) {
    return alert("Le montant dépasse le solde disponible de ce clippeur.");
  }
  if (
    !confirm(
      `Enregistrer un paiement de ${amount.toLocaleString("fr-FR")} FCFA à ${clipperName(userId)} ?\n\nSolde après paiement : ${Math.max(0, Math.round(stats.balance - amount)).toLocaleString("fr-FR")} FCFA.`,
    )
  ) {
    return;
  }
  await perform(
    () => callRpc("record_payout", { p_user: userId, p_amount: amount }),
    "Paiement enregistré.",
  );
}
