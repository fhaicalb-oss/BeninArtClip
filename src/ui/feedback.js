/** Retour utilisateur uniforme : bannière, messages et loaders de boutons. */
import { $ } from "../utils.js";

let toastTimer = null;

/** Affiche un message en haut de l'écran (success | error | info). */
export function notify(message, type = "info", duration = 5000) {
  const toast = $("#appToast");
  if (!toast) return;
  toast.textContent = message;
  toast.dataset.type = type;
  toast.hidden = false;
  clearTimeout(toastTimer);
  if (duration > 0) {
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, duration);
  }
}

export function clearNotify() {
  clearTimeout(toastTimer);
  const toast = $("#appToast");
  if (toast) toast.hidden = true;
}

/** Met à jour le libellé d'un bouton sans écraser son loader. */
export function setLabel(button, text) {
  if (!button) return;
  const label = button.querySelector(".btn-label");
  if (label) label.textContent = text;
  else button.textContent = text;
}

/** Affiche/masque le spinner centré d'un bouton et le désactive. */
export function setLoading(button, loading) {
  if (!button) return;
  button.disabled = Boolean(loading);
  button.classList.toggle("loading", Boolean(loading));
  button.setAttribute("aria-busy", String(Boolean(loading)));
}

function setAdminMessage(text) {
  const node = $("#admMsg");
  if (node) node.textContent = text;
}

/**
 * Exécute une action. Avec `message`, affiche aussi le statut dans l'espace admin.
 * Retourne true en cas de succès.
 */
export async function perform(action, message = null) {
  if (message) setAdminMessage("Action en cours…");
  try {
    await action();
    if (message) {
      setAdminMessage(message);
      notify(message, "success");
    }
    return true;
  } catch (error) {
    const text = error?.message || String(error);
    if (message) setAdminMessage(`Échec : ${text}`);
    notify(`Impossible d’enregistrer : ${text}`, "error", 7000);
    return false;
  }
}
