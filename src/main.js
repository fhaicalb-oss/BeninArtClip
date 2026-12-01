/** Point d'entrée : câblage des modules et démarrage. */
import { $ } from "./utils.js";
import { initClient } from "./db.js";
import { initStore, on } from "./store.js";
import { render } from "./ui/render.js";
import { initAuth, wireAuth } from "./features/auth.js";
import { wireCampaigns } from "./features/campaigns.js";
import { wireClips } from "./features/clips.js";
import { wirePayouts } from "./features/payouts.js";
import { wireEvents } from "./events.js";

function showBootFailure(error) {
  console.error("[app] démarrage :", error);
  const banner = $("#off");
  if (banner) {
    banner.hidden = false;
    banner.textContent = `Le démarrage a échoué : ${error.message || error}`;
  }
  render();
}

async function boot() {
  window.__bapBooted = true;
  ["change", "session", "render"].forEach((event) => on(event, render));

  wireEvents();
  wireAuth();
  wireCampaigns();
  wireClips();
  wirePayouts();

  try {
    initClient();
  } catch (error) {
    showBootFailure(new Error(`Site non configuré : ${error.message}`));
    return;
  }

  initStore();
  render();
  // L'auth se résout en arrière-plan : l'accueil public reste visible immédiatement.
  initAuth().catch((error) => console.warn("[auth] init :", error));
}

boot().catch(showBootFailure);
