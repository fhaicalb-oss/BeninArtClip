/** Connexion, inscription, réinitialisation et changement de mot de passe. */
import { $ } from "../utils.js";
import { clearPrivateData, emit, session } from "../store.js";
import {
  amIAdmin,
  getSession,
  onAuthChange,
  refreshAll,
  resetPassword,
  signIn,
  signOut,
  signUp,
  updatePassword,
  upsert,
} from "../db.js";
import { goAfterAuth, navigate } from "../ui/navigation.js";
import { notify, setLoading } from "../ui/feedback.js";

const AUTH_MESSAGES = [
  [/invalid login credentials/i, "E-mail ou mot de passe incorrect."],
  [/email not confirmed/i, "Confirme ton adresse e-mail avant de te connecter."],
  [/already registered/i, "Cette adresse est déjà inscrite."],
  [/password should be at least/i, "Le mot de passe doit contenir au moins 6 caractères."],
  [/rate limit/i, "Trop de tentatives. Réessaie dans quelques minutes."],
];

const friendlyError = (error) => {
  const text = error?.message || String(error);
  return AUTH_MESSAGES.find(([pattern]) => pattern.test(text))?.[1] || text;
};

/** Message visible à la fois dans le formulaire et dans la bannière du haut. */
function say(node, text, type = "info") {
  if (node) node.textContent = text;
  notify(text, type, type === "error" ? 7000 : 5000);
}

function showAuthBox(which) {
  const login = $("#loginBox");
  const signup = $("#signupBox");
  if (login) login.hidden = which !== "login";
  if (signup) signup.hidden = which !== "signup";
}

/** Sérialise les mises à jour de session (event Supabase + appel direct). */
let queue = Promise.resolve();
export function applySession(event, authSession) {
  queue = queue
    .then(() => apply(event, authSession))
    .catch((error) => console.error("[auth] session :", error));
  return queue;
}

async function apply(event, authSession) {
  const uid = authSession?.user?.id ?? null;
  session.uid = uid;
  session.email = authSession?.user?.email ?? null;
  session.admin = false;

  if (uid) {
    // Met à jour l'UI tout de suite pour débloquer la navigation.
    emit("session");
    try {
      session.admin = await Promise.race([
        amIAdmin(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("délai dépassé")), 8000),
        ),
      ]);
    } catch (error) {
      console.warn("[auth] statut admin indisponible :", error.message);
    }
    if (
      pendingName &&
      pendingEmail &&
      session.email?.toLowerCase() === pendingEmail
    ) {
      const name = pendingName;
      pendingName = "";
      pendingEmail = "";
      upsertProfile(uid, name).catch(() => {});
    }
  } else {
    clearPrivateData();
  }

  if (event === "PASSWORD_RECOVERY") navigate("pw");
  if (!session.admin && $("#adm").classList.contains("on")) navigate("home");
  if (!session.uid) {
    const current = document.querySelector("main > section.on")?.id;
    if (current && !["home", "auth", "pw"].includes(current)) navigate("home");
  }

  emit("session");
  refreshAll().catch((error) => console.warn("[auth] refreshAll :", error));
}

async function handleLogin() {
  const email = $("#aE").value.trim();
  const password = $("#aP").value;
  const message = $("#aMsg");
  const button = $("#aIn");

  if (!email || password.length < 6) {
    say(message, "E-mail et mot de passe (6 caractères min.) requis.", "error");
    return;
  }

  setLoading(button, true);
  if (message) message.textContent = "";
  try {
    const result = await signIn(email, password);
    if (result.error) {
      say(message, friendlyError(result.error), "error");
      return;
    }
    if (result.data.session) {
      notify("Connexion réussie. Bienvenue !", "success");
      await applySession("SIGNED_IN", result.data.session);
      goAfterAuth();
    }
  } catch (error) {
    say(message, friendlyError(error), "error");
  } finally {
    setLoading(button, false);
  }
}

async function handleSignup() {
  const first = $("#rFirst").value.trim();
  const last = $("#rLast").value.trim();
  const email = $("#rE").value.trim();
  const password = $("#rP").value;
  const confirm = $("#rP2").value;
  const message = $("#rMsg");
  const button = $("#aUp");

  if (!first || !last) {
    say(message, "Renseigne ton prénom et ton nom.", "error");
    return;
  }
  if (!email) {
    say(message, "L’e-mail est requis.", "error");
    return;
  }
  if (password.length < 6) {
    say(message, "Le mot de passe doit contenir au moins 6 caractères.", "error");
    return;
  }
  if (password !== confirm) {
    say(message, "Les mots de passe ne correspondent pas.", "error");
    return;
  }

  const fullName = `${first} ${last}`.replace(/\s+/g, " ").trim().slice(0, 30);
  setLoading(button, true);
  if (message) message.textContent = "";
  try {
    const result = await signUp(email, password);
    if (result.error) {
      say(message, friendlyError(result.error), "error");
      return;
    }
    if (result.data.session) {
      await applySession("SIGNED_IN", result.data.session);
      await upsertProfile(result.data.session.user.id, fullName);
      notify("Compte créé. Bienvenue sur BéninArtclip !", "success");
      navigate("home");
    } else {
      pendingName = fullName;
      pendingEmail = email.toLowerCase();
      showAuthBox("login");
      $("#aE").value = email;
      say(
        $("#aMsg"),
        "Compte créé. Vérifie ton e-mail, confirme ton inscription, puis connecte-toi ici.",
        "success",
      );
    }
  } catch (error) {
    say(message, friendlyError(error), "error");
  } finally {
    setLoading(button, false);
  }
}

let pendingName = "";
let pendingEmail = "";

async function upsertProfile(userId, name) {
  try {
    await upsert("clippers", { user_id: userId, name });
  } catch (error) {
    console.warn("[auth] profil différé :", error.message);
    say(
      $("#profileMsg"),
      "Compte créé. Complète ton pseudo dans Gains si besoin.",
      "info",
    );
  }
}

async function forgotPassword() {
  const email = $("#aE").value.trim();
  const message = $("#aMsg");
  if (!email) {
    say(
      message,
      "Entre ton e-mail ci-dessus, puis touche à nouveau « Mot de passe oublié ? ».",
      "error",
    );
    return;
  }
  if (message) message.textContent = "";
  try {
    const { error } = await resetPassword(email);
    say(
      message,
      error
        ? friendlyError(error)
        : "Si cette adresse correspond à un compte, un e-mail de réinitialisation a été envoyé. Vérifie aussi tes spams.",
      error ? "error" : "success",
    );
  } catch (error) {
    say(message, friendlyError(error), "error");
  }
}

async function changePassword() {
  const value = $("#nP").value;
  const message = $("#nMsg");
  const button = $("#nSave");
  if (value.length < 6) {
    say(message, "6 caractères minimum.", "error");
    return;
  }
  setLoading(button, true);
  if (message) message.textContent = "";
  try {
    const { error } = await updatePassword(value);
    if (error) {
      say(message, friendlyError(error), "error");
      return;
    }
    $("#nP").value = "";
    say(message, "Mot de passe modifié avec succès.", "success");
  } catch (error) {
    say(message, friendlyError(error), "error");
  } finally {
    setLoading(button, false);
  }
}

function openLogoutDialog() {
  const dialog = $("#logoutDialog");
  if (dialog?.showModal) dialog.showModal();
  else if (confirm("Voulez-vous vraiment vous déconnecter ?")) confirmLogout();
}

async function confirmLogout() {
  const dialog = $("#logoutDialog");
  dialog?.close?.();
  const button = $("#authBtn");
  setLoading(button, true);
  const { error } = await signOut();
  setLoading(button, false);
  if (error) {
    say($("#aMsg"), "Impossible de fermer la session : " + error.message, "error");
    return;
  }
  showAuthBox("login");
  say($("#aMsg"), "Tu es déconnecté. À bientôt !", "success");
  navigate("home");
}

export function wireAuth() {
  showAuthBox("login");
  $("#aIn").onclick = handleLogin;
  $("#aUp").onclick = handleSignup;
  $("#showSignup").onclick = (event) => {
    event.preventDefault();
    $("#aMsg").textContent = "";
    showAuthBox("signup");
  };
  $("#showLogin").onclick = (event) => {
    event.preventDefault();
    $("#rMsg").textContent = "";
    showAuthBox("login");
  };
  $("#aFg").onclick = (event) => {
    event.preventDefault();
    forgotPassword();
  };
  $("#chPw").onclick = () => {
    $("#nMsg").textContent = "";
    navigate("pw");
  };
  $("#nSave").onclick = changePassword;

  /* Le bouton du haut gère lui-même les deux états pour éviter toute double action. */
  $("#authBtn").onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!session.uid) return navigate("auth");
    openLogoutDialog();
  };
  $("#logoutCancel").onclick = () => $("#logoutDialog")?.close?.();
  $("#logoutConfirm").onclick = confirmLogout;
}

export async function initAuth() {
  onAuthChange((event, authSession) => applySession(event, authSession));
  await applySession("INITIAL_SESSION", await getSession());
}
