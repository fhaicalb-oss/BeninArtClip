/* CONFIG : colle ici l'URL et la clé "anon" de ton projet Supabase (voir LISEZMOI.md) */
const SB_URL = "https://kmkqzqnxawpvjtibikqm.supabase.co",
  SB_KEY = "sb_publishable_HiopYZp2EoKN7KLBCpgxXw_AmNKVC0S";
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const fc = (n) => Math.round(n || 0).toLocaleString("fr-FR") + " FCFA",
  fv = (n) =>
    n >= 1e6
      ? (n / 1e6).toFixed(2).replace(".", ",") + " M"
      : n >= 1e4
        ? Math.round(n / 1e3) + " k"
        : (n || 0).toLocaleString("fr-FR");
const S = { camps: [], clips: [], subs: [], cl: [], pay: [], pi: [] };
let db = null,
  uid = null,
  adm = false,
  flt = "cur",
  rby = "v",
  pf = 0,
  pendingDestination = "home",
  payinfoSubscribed = false;
const bg = (c, h) =>
  c.img
    ? `linear-gradient(180deg,rgba(0,0,0,.05) 30%,rgba(0,0,0,.82)),url('${esc(c.img)}') center/cover`
    : `linear-gradient(160deg,hsl(${h} 40% 30%),hsl(${h} 30% 8%))`;
async function shrink(f, m = 1000) {
  const b = await createImageBitmap(f),
    k = Math.min(1, m / Math.max(b.width, b.height)),
    c = document.createElement("canvas");
  c.width = Math.round(b.width * k);
  c.height = Math.round(b.height * k);
  c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
}
async function upImg(f) {
  const b = await shrink(f),
    n = rid() + ".jpg",
    { error } = await sb.storage
      .from("campaigns")
      .upload(n, b, { contentType: "image/jpeg" });
  if (error) throw error;
  return sb.storage.from("campaigns").getPublicUrl(n).data.publicUrl;
}
const rid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const camp = (id) =>
  S.camps.find((c) => c.id === id) || {
    title: "(campagne inexistante ou supprimée)",
    rate: 0,
  };
const name = (id) => (S.cl.find((c) => c.id === id) || {}).name || "Clippeur",
  ini = (n) => (n || "?").slice(0, 2).toUpperCase();
const gain = (c) => ((c.views || 0) / 1000) * (camp(c.campId).rate || 0);
const days = (c) =>
  c.end ? Math.ceil((new Date(c.end) - Date.now()) / 864e5) : null;
const live = (c) =>
  c.status !== "closed" &&
  (days(c) === null || days(c) >= 0) &&
  (!c.budget || used(c) < c.budget);
const used = (c) =>
  S.clips.filter((x) => x.campId === c.id).reduce((a, x) => a + gain(x), 0);
function stats(u) {
  const m = S.clips.filter((c) => c.userId === u),
    v = m.reduce((a, c) => a + (c.views || 0), 0),
    g = m.reduce((a, c) => a + gain(c), 0),
    p = S.pay
      .filter((x) => x.userId === u)
      .reduce((a, x) => a + (Number(x.amount) || 0), 0);
  return { v, g, p, k: m.length, bal: g - p };
}
const tg = (s) =>
  `<span class="tag ${s === "approved" ? "ok" : s === "rejected" ? "no" : "w"}">${s === "approved" ? "Validé" : s === "rejected" ? "Refusé" : "En attente"}</span>`;
const stc = (l, v, a) =>
  `<div class="st"><b class="${a ? "a" : ""}">${v}</b><small>${l}</small></div>`;
function cardC(c) {
  const h = [...c.title].reduce((a, x) => a + x.charCodeAt(0), 0) % 360,
    d = days(c),
    u = used(c),
    left = Math.max(0, (c.budget || 0) - u),
    pc = c.budget ? Math.min(100, (u / c.budget) * 100) : 0;
  return `<div class="cc ${c.boost ? "bo" : ""}" data-d="${c.id}" style="background:${bg(c, h)}">${c.img ? "" : `<span class="ini">${esc((c.title || "?")[0])}</span>`}<div class="tg">${c.boost ? '<span class="tag y">⚡ Boostée</span>' : ""}${d !== null ? `<span class="tag">${d >= 0 ? "J-" + d : "Terminée"}</span>` : ""}</div><h3>${esc(c.title)}</h3><p style="color:#ddd">♪ ${esc(c.sub || "")}</p><hr><div class="r"><div><b>${fc(c.rate)}</b><br><small>pour 1 000 vues</small></div><div style="text-align:right"><b style="font-size:20px">${fc(left)}</b><br><small>de budget restant</small></div></div><div class="pg"><i style="width:${pc}%"></i></div></div>`;
}
function detail(id) {
  const c = camp(id);
  if (!c.id) return;
  const h = [...c.title].reduce((a, x) => a + x.charCodeAt(0), 0) % 360,
    cl = S.clips.filter((x) => x.campId === id),
    by = {};
  cl.forEach((x) => (by[x.userId] = (by[x.userId] || 0) + (x.views || 0)));
  const ord = Object.keys(by).sort((a, b) => by[b] - by[a]),
    rk = ord.indexOf(uid),
    mine = cl.filter((x) => x.userId === uid).reduce((a, x) => a + gain(x), 0),
    u = used(c),
    pc = c.budget ? Math.min(100, (u / c.budget) * 100) : 0;
  $("#det").innerHTML =
    `<p><a href="#" data-go="camps" style="text-decoration:none">‹ Retour</a></p><div class="hero" style="background:${bg(c, h)}">${days(c) !== null ? `<span class="tag">${days(c) >= 0 ? "J-" + days(c) : "Terminée"}</span>` : ""}<h1>${esc(c.title)}</h1><p>${esc(c.sub || "")}</p></div>
 <div class="card hl"><b>Prêt à clipper ?</b><p class="mu">Crée ton clip, publie-le puis dépose le lien.</p><button class="cta" data-dep="${id}" style="margin-bottom:0">Déposer un clip</button></div>
 <div class="grid">${stc("pour 1 000 vues", fc(c.rate))}${stc("clippeurs", ord.length)}${stc("ton rang", rk >= 0 ? "#" + (rk + 1) : "–")}${stc("gagné ici", fc(mine), 1)}</div>
 <div class="card"><div class="row"><b>Avancement de la campagne</b><b>${Math.round(pc)} %</b></div><div class="pg"><i style="width:${pc}%"></i></div><p class="mu">Il reste environ ${fc(Math.max(0, (c.budget || 0) - u))} à gagner</p></div>
 <div class="card"><span class="eb">🔥 Le brief</span><h3 style="margin-top:8px">${esc(c.title)} – ${esc(c.sub || "")}</h3><p style="white-space:pre-wrap">${esc(c.desc || "Pas de consignes particulières.")}</p><p><a href="https://wa.me/?text=${encodeURIComponent("Gagne de l’argent en clippant « " + c.title + " » sur BéninArtclip : " + fc(c.rate) + " pour 1 000 vues !")}" target="_blank" rel="noopener">Partager sur WhatsApp ›</a></p>${c.link ? `<p><a href="${esc(c.link)}" target="_blank" rel="noopener">Contenu source ›</a></p>` : ""}</div>`;
  go("det");
}
function go(t) {
  if (t === "auth") pendingDestination = "home";
  if (["dep", "gains"].includes(t) && !uid) {
    pendingDestination = t;
    t = "auth";
  } else if (t !== "auth") {
    pendingDestination = "home";
  }
  if (t === "adm" && !adm) t = "home";
  document
    .querySelectorAll("section")
    .forEach((s) => s.classList.toggle("on", s.id === t));
  const n = t === "det" ? "camps" : t;
  document
    .querySelectorAll("#nav button")
    .forEach((b) => b.classList.toggle("on", b.dataset.go === n));
  $("nav").hidden = t === "adm";
  document.body.classList.toggle("admin-space", t === "adm");
  $("#admBtn").textContent =
    t === "adm" ? "↩ Espace clippeur" : "🎛 Espace admin";
  scrollTo(0, 0);
}
function render() {
  $("#admBtn").hidden = !adm;
  const me = S.cl.find((c) => c.id === uid),
    s = uid ? stats(uid) : stats("-");
  $("#hi").textContent = "Salut" + (me ? " " + me.name : "") + ".";
  $("#needP").hidden = !(uid && !me);
  $("#hBal").textContent = fc(s.bal);
  const pm = Math.min(100, (Math.max(0, s.bal) / 5000) * 100);
  $("#hPg").style.width = pm + "%";
  $("#hMin").textContent =
    s.bal >= 5000
      ? "Tu peux être payé ! Contacte l’admin."
      : "Encore " +
        fc(5000 - Math.max(0, s.bal)) +
        " avant ton premier versement";
  $("#how").hidden = s.k > 0;
  const seen = (() => {
    try {
      return JSON.parse(localStorage.getItem("bap_seen") || "{}");
    } catch (e) {
      return {};
    }
  })();
  $("#notif").innerHTML = S.subs
    .filter(
      (x) =>
        x.userId === uid && x.status !== "pending" && seen[x.id] !== x.status,
    )
    .map(
      (x) =>
        `<div class="card hl row"><span>${x.status === "approved" ? "✅" : "❌"} Ton clip <b>${esc(camp(x.campId).title)}</b> ${x.status === "approved" ? "a été validé !" : "a été refusé."}</span><button class="b sm s" data-a="seen" data-id="${x.id}">OK</button></div>`,
    )
    .join("");
  $("#payHist").innerHTML =
    S.pay
      .filter((x) => x.userId === uid)
      .sort((a, b) => b.at - a.at)
      .map(
        (x) =>
          `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--bd)"><span class="mu">${new Date(x.at).toLocaleDateString("fr-FR")}</span><b>${fc(x.amount)}</b></div>`,
      )
      .join("") || `<p class="mu">Aucun paiement pour l’instant.</p>`;
  $("#hTot").textContent = fc(s.g);
  $("#gBal").textContent = fc(s.bal);
  $("#gTot").textContent = fc(s.g);
  $("#gPaid").textContent = fc(s.p);
  $("#gViews").textContent = fv(s.v) + " · " + s.k;
  const pts = S.clips
    .filter((c) => c.userId === uid)
    .sort((a, b) => a.at - b.at);
  let cum = 0;
  const ys = pts.map((c) => (cum += gain(c)));
  $("#spark").innerHTML =
    ys.length > 1
      ? `<polyline fill="none" stroke="var(--ac)" stroke-width="2" vector-effect="non-scaling-stroke" points="${ys.map((y, i) => `${(i / (ys.length - 1)) * 100},${38 - (y / ys[ys.length - 1]) * 34}`).join(" ")}"/>`
      : "";
  const cur = S.camps.filter(live);
  $("#hCamps").innerHTML =
    cur.slice(0, 3).map(cardC).join("") ||
    `<p class="mu">Aucune campagne active pour l’instant.</p>`;
  const pool = cur.reduce(
    (a, c) => a + Math.max(0, (c.budget || 0) - used(c)),
    0,
  );
  $("#cSub").textContent =
    `${cur.length} ouverte(s) · jusqu’à ${fc(pool)} à prendre`;
  const L = S.camps.filter((c) =>
    flt === "cur" ? live(c) : flt === "boost" ? live(c) && c.boost : !live(c),
  );
  $("#campList").innerHTML =
    L.map(cardC).join("") || `<p class="mu">Rien ici pour le moment.</p>`;
  const keep = $("#sCamp").value;
  $("#sCamp").innerHTML = cur
    .map(
      (c) =>
        `<option value="${c.id}">${esc(c.title)} – ${esc(c.sub || "")}</option>`,
    )
    .join("");
  if (keep) $("#sCamp").value = keep;
  if (
    me &&
    document.activeElement.id !== "pName" &&
    document.activeElement.id !== "pPay"
  ) {
    $("#pName").value = me.name || "";
    if (!pf) {
      pf = 1;
      db.collection("payinfo")
        .doc(uid)
        .get()
        .then((d) => {
          const v = d.exists && d.data();
          if (v && v.pay && !$("#pPay").value) $("#pPay").value = v.pay;
        })
        .catch(() => {});
    }
  }
  $("#myClips").innerHTML =
    S.subs
      .filter((x) => x.userId === uid)
      .sort((a, b) => b.at - a.at)
      .map((x) => {
        const c = S.clips.find((k) => k.id === x.id);
        return `<div class="card"><div class="row"><b>${esc(camp(x.campId).title)}</b>${tg(x.status)}</div><p class="mu"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url)}</a></p>${c ? `<p>${fv(c.views)} vues · <b>${fc(gain(c))}</b></p>` : ""}</div>`;
      })
      .join("") || `<p class="mu">Tu n’as encore soumis aucun clip.</p>`;
  const rows = S.cl
      .map((c) => ({ id: c.id, n: c.name || "Clippeur", ...stats(c.id) }))
      .filter((r) => r.v > 0 || r.g > 0)
      .sort((a, b) => (rby === "g" ? b.g - a.g : b.v - a.v)),
    val = (r) => (rby === "g" ? fc(r.g) : fv(r.v));
  $("#rSub").textContent = `${rows.length} clippeurs classés`;
  const mi = rows.findIndex((r) => r.id === uid);
  $("#rMe").hidden = mi < 0;
  if (mi >= 0) {
    const nx = rows[mi - 1];
    $("#rMe").innerHTML =
      `<div class="n">#${mi + 1}</div><div><b>Toi, ${val(rows[mi])}${rby === "g" ? "" : " vues"}</b><p class="mu">${nx ? `Plus que ${rby === "g" ? fc(nx.g - rows[mi].g) : fv(nx.v - rows[mi].v) + " vues"} pour passer ${esc(nx.n)}.` : "Tu es en tête ! 👑"}</p></div>`;
  }
  const pd = [1, 0, 2]
    .map(
      (i) =>
        rows[i] &&
        `<div class="p${i + 1}"><div class="av">${ini(rows[i].n)}</div><b>${esc(rows[i].n)}</b><p class="mu">${val(rows[i])}</p><div class="bl">${i + 1}</div></div>`,
    )
    .filter(Boolean);
  $("#pod").innerHTML = pd.join("");
  $("#topList").innerHTML = rows
    .slice(3)
    .map(
      (r, i) =>
        `<div class="card rk ${r.id === uid ? "hl" : ""}"><span class="n">${i + 4}</span><div class="av">${ini(r.n)}</div><div style="flex:1"><b>${esc(r.n)}</b><div class="mu">${r.k} clips</div></div><b>${val(r)}</b></div>`,
    )
    .join("");
  if (!adm) return;
  const pend = S.subs.filter((x) => x.status === "pending");
  $("#nPend").textContent = pend.length;
  const tv = S.clips.reduce((a, c) => a + (c.views || 0), 0),
    tgn = S.clips.reduce((a, c) => a + gain(c), 0),
    tp = S.pay.reduce((a, x) => a + x.amount, 0);
  $("#admStats").innerHTML =
    stc("clippeurs", S.cl.length) +
    stc("clips validés", S.clips.length) +
    stc("vues totales", fv(tv)) +
    stc("revenus dus", fc(tgn)) +
    stc("déjà payé", fc(tp)) +
    stc("reste à payer", fc(tgn - tp), 1);
  $("#modList").innerHTML =
    pend
      .map(
        (x) =>
          `<div class="card"><div class="row"><b>${esc(name(x.userId))}</b><span class="mu">${esc(camp(x.campId).title)}</span></div><p><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url)}</a></p><button class="b sm" data-a="ok" data-id="${x.id}">Valider</button> <button class="b sm d" data-a="no" data-id="${x.id}">Refuser</button></div>`,
      )
      .join("") || `<p class="mu">Rien à modérer. 🎉</p>`;
  $("#clipList").innerHTML =
    S.clips
      .map(
        (c) =>
                `<div class="card"><div class="row"><b>${esc(name(c.userId))}</b><span class="mu">${esc(camp(c.campId).title)}</span></div><p class="mu"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a></p><div class="row"><input type="number" min="0" step="1" value="${c.views || 0}" id="v${c.id}" style="width:130px;margin:0"><b>${fc(gain(c))}</b><span><button class="b sm" data-a="views" data-id="${c.id}">OK</button> <button class="b sm d" data-a="delclip" data-id="${c.id}">Retirer</button></span></div></div>`,
      )
      .join("") || `<p class="mu">Aucun clip validé.</p>`;
  $("#payList").innerHTML = S.cl
    .map((c) => ({ ...c, ...stats(c.id) }))
    .map(
      (r) =>
        `<div class="card"><div class="row"><b>${esc(r.name || "Clippeur")}</b><span class="mu">MoMo : ${esc((S.pi.find((x) => x.id === r.id) || {}).pay || "non renseigné")}</span></div><p>Gagné ${fc(r.g)} · Payé ${fc(r.p)} · <b>Solde ${fc(r.bal)}</b></p><div class="row"><input type="number" min="1" step="1" max="${Math.max(0, Math.floor(r.bal))}" id="p${r.id}" placeholder="Montant payé" style="width:150px;margin:0"><button class="b sm" data-a="pay" data-id="${r.id}">Enregistrer le paiement</button></div></div>`,
    )
    .join("");
  $("#admCamps").innerHTML =
    S.camps
      .map(
        (c) =>
          `<div class="card row"><span><b>${esc(c.title)}</b> ${live(c) ? '<span class="tag ok">Active</span>' : '<span class="tag no">Clôturée</span>'}</span><span><label class="b sm s" style="display:inline-block;cursor:pointer">📷<input type="file" accept="image/*" data-pc="${c.id}" hidden></label> <button class="b sm s" data-a="tog" data-id="${c.id}">${c.status === "closed" ? "Réactiver" : "Clôturer"}</button> <button class="b sm d" data-a="delc" data-id="${c.id}">Supprimer</button></span></div>`,
      )
      .join("") || `<p class="mu">Aucune campagne.</p>`;
}
const col = (k) => db.collection(k),
  run = async (f) => {
    try {
      if (adm) $("#admMsg").textContent = "Action en cours…";
      await f();
      if (adm) $("#admMsg").textContent = "Action enregistrée.";
    } catch (e) {
      if (adm) $("#admMsg").textContent = "Échec de l’action.";
      alert(
        "Impossible d’enregistrer l’action : " + ((e && e.message) || e),
      );
    }
  };
document.body.onclick = (e) => {
  const t = e.target,
    cc = t.closest("[data-d]"),
    g = t.closest("[data-go]"),
    dp = t.closest("[data-dep]");
  if (dp) {
    go("dep");
    $("#sCamp").value = dp.dataset.dep;
    return;
  }
  if (g) {
    e.preventDefault();
    go(g.dataset.go);
    return;
  }
  if (cc) {
    detail(cc.dataset.d);
    return;
  }
  if (t.dataset.f) {
    flt = t.dataset.f;
    document
      .querySelectorAll("#chips button")
      .forEach((b) => b.classList.toggle("on", b === t));
    render();
    return;
  }
  if (t.dataset.r) {
    rby = t.dataset.r;
    document
      .querySelectorAll("#rchips button")
      .forEach((b) => b.classList.toggle("on", b === t));
    render();
    return;
  }
  if (t.id === "admBtn") {
    go($("#adm").classList.contains("on") ? "home" : "adm");
    return;
  }
  const action = t.closest("[data-a]"),
    a = action && action.dataset.a,
    id = action && action.dataset.id;
  if (a === "seen") {
    try {
      const o = JSON.parse(localStorage.getItem("bap_seen") || "{}"),
        x = S.subs.find((s) => s.id === id);
      if (x) o[id] = x.status;
      localStorage.setItem("bap_seen", JSON.stringify(o));
    } catch (e) {}
    render();
    return;
  }
  if (!a || !db) return;
  if (
    ["ok", "no", "views", "delclip", "pay", "tog", "delc"].includes(a) &&
    !adm
  ) {
    go("home");
    return;
  }
  if (a === "ok") {
    const submission = S.subs.find((s) => s.id === id);
    if (!submission || submission.status !== "pending") return;
    run(async () => {
      await col("clips").doc(id).set({
        campId: submission.campId,
        userId: submission.userId,
        url: submission.url,
        views: 0,
        at: Date.now(),
      });
      await col("submissions").doc(id).update({ status: "approved" });
    });
  }
  if (a === "no")
    run(() => col("submissions").doc(id).update({ status: "rejected" }));
  if (a === "views") {
    const clip = S.clips.find((x) => x.id === id),
      views = Number($("#v" + id).value),
      campaign = clip && camp(clip.campId);
    if (!clip || !Number.isInteger(views) || views < 0) {
      alert("Le nombre de vues doit être un entier positif ou nul.");
      return;
    }
    const otherSpend = S.clips
      .filter((x) => x.campId === clip.campId && x.id !== id)
      .reduce((sum, x) => sum + gain(x), 0);
    const proposedSpend =
      otherSpend + (views / 1000) * (campaign.rate || 0);
    if (
      campaign.budget &&
      proposedSpend > campaign.budget &&
      proposedSpend > used(campaign)
    ) {
      alert("Cette mise à jour dépasserait le budget restant de la campagne.");
      return;
    }
    run(() => col("clips").doc(id).update({ views }));
  }
  if (a === "delclip" && confirm("Retirer ce clip ?"))
    run(async () => {
      await col("clips").doc(id).delete();
      await col("submissions").doc(id).update({ status: "rejected" });
    });
  if (a === "pay") {
    const m = Number($("#p" + id).value),
      balance = stats(id).bal;
    if (!Number.isInteger(m) || m <= 0) {
      alert("Saisis un montant entier supérieur à zéro.");
      return;
    }
    if (m > balance) {
      alert("Le montant dépasse le solde disponible de ce clippeur.");
      return;
    }
    run(() =>
      col("payouts")
        .doc(rid())
        .set({ userId: id, amount: m, at: Date.now() }),
    );
  }
  if (a === "tog") {
    const c = camp(id);
    run(() =>
      col("campaigns")
        .doc(id)
        .update({ status: c.status === "closed" ? "active" : "closed" }),
    );
  }
  if (a === "delc" && confirm("Supprimer cette campagne ?"))
    run(() => col("campaigns").doc(id).delete());
};
document.body.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.pc && t.files[0]) {
    if (!adm) return;
    run(async () => {
      const u = await upImg(t.files[0]);
      await col("campaigns").doc(t.dataset.pc).update({ img: u });
      t.value = "";
      alert("Photo enregistrée ✅");
    });
  }
});
$("#addC").onclick = () => {
  if (!adm) return;
  const t = $("#cT").value.trim(),
    r = Number($("#cR").value),
    budget = Number($("#cB").value),
    end = $("#cE").value;
  if (!t || !Number.isFinite(r) || r <= 0)
    return alert("Le titre et une rémunération supérieure à zéro sont requis.");
  if (!Number.isInteger(budget) || budget <= 0)
    return alert("Indique un budget total entier supérieur à zéro.");
  if (end && Number.isNaN(Date.parse(end)))
    return alert("La date de fin de campagne est invalide.");
  const source = $("#cL").value.trim();
  if (source) {
    try {
      if (!["http:", "https:"].includes(new URL(source).protocol)) throw new Error();
    } catch (e) {
      return alert("Le lien du contenu source doit être une URL HTTP ou HTTPS valide.");
    }
  }
  run(async () => {
    const f = $("#cI").files[0],
      img = f ? await upImg(f) : "";
    await col("campaigns")
      .doc(rid())
      .set({
        title: t,
        sub: $("#cS").value.trim(),
        desc: $("#cD").value.trim(),
        link: $("#cL").value.trim(),
        rate: r,
        budget,
        end,
        boost: $("#cBo").checked,
        status: "active",
        at: Date.now(),
        ...(img ? { img } : {}),
      });
    ["cT", "cS", "cD", "cL", "cR", "cB", "cE", "cI"].forEach(
      (i) => ($("#" + i).value = ""),
    );
    $("#cBo").checked = false;
  });
};
$("#saveP").onclick = () => {
  if (!uid) {
    go("auth");
    return;
  }
  const n = $("#pName").value.trim();
  if (!n) return alert("Choisis un pseudo.");
  if (n.length > 30) return alert("Le pseudo doit contenir 30 caractères maximum.");
  {
    const py = $("#pPay").value.trim();
    run(async () => {
      await col("clippers").doc(uid).set({ name: n });
      await col("payinfo").doc(uid).set({ pay: py });
      $("#profileMsg").textContent = "Profil enregistré. Ton espace clippeur est prêt.";
      pf = 0;
    });
  }
};
$("#sendC").onclick = () => {
  if (!uid) {
    go("auth");
    return;
  }
  const u = $("#sUrl").value.trim(),
    c = $("#sCamp").value;
  if (!S.cl.find((x) => x.id === uid)) {
    alert("Crée d’abord ton profil (pseudo).");
    go("gains");
    return;
  }
  if (!S.camps.some((campaign) => campaign.id === c && live(campaign)))
    return alert("Choisis une campagne encore active.");
  let clipUrl;
  try {
    clipUrl = new URL(u);
  } catch (e) {}
  if (!clipUrl || !["http:", "https:"].includes(clipUrl.protocol))
    return alert("Choisis une campagne et colle un lien valide.");
  if (S.subs.some((x) => x.url.trim().toLowerCase() === u.toLowerCase() && x.status !== "rejected"))
    return alert("Ce lien a déjà été envoyé.");
  run(async () => {
    await col("submissions").doc(rid()).set({
      userId: uid,
      campId: c,
      url: u,
      status: "pending",
      at: Date.now(),
    });
    $("#sUrl").value = "";
    $("#sMsg").textContent = "Clip envoyé ! Il sera modéré rapidement.";
  });
};
const sub = (p, k) =>
  col(p).onSnapshot(
    (s) => {
      S[k] = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    },
    () => {},
  );
const L = {};
let sb = null;
const load = async (k) => {
  const { data } = await sb.from("docs").select("id,data").eq("coll", k);
  if (!data) return;
  (L[k] || []).forEach((f) =>
    f({ docs: data.map((r) => ({ id: r.id, data: () => r.data })) }),
  );
};
const w = async (q, k) => {
  const { error } = await q;
  if (error) throw error;
  load(k);
};
async function sess(se) {
  uid = se ? se.user.id : null;
  adm = false;
  if (uid) {
    const { data, error } = await sb
      .from("admins")
      .select("user_id")
      .eq("user_id", uid);
    adm = !error && !!(data && data.length);
  }
  if (!adm) S.pi = [];
  $("#authBtn").textContent = uid ? "Déconnexion" : "Connexion";
  pf = 0;
  if (!adm && $("#adm").classList.contains("on")) go("home");
  if (adm && !payinfoSubscribed) {
    sub("payinfo", "pi");
    payinfoSubscribed = true;
  }
  Object.keys(L).forEach(load);
  render();
}
async function auth(up) {
  const email = $("#aE").value.trim(),
    password = $("#aP").value,
    m = $("#aMsg");
  if (!email || password.length < 6) {
    m.textContent = "E-mail et mot de passe (6 caractères min.) requis.";
    return;
  }
  m.textContent = up ? "Création du compte…" : "Connexion…";
  try {
    const r = up
      ? await sb.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: location.origin + location.pathname },
        })
      : await sb.auth.signInWithPassword({ email, password });
    if (r.error) {
      m.textContent = r.error.message;
      return;
    }
    if (r.data.session) {
      uid = r.data.session.user.id;
      m.textContent = "";
      if (up) {
        $("#profileMsg").textContent =
          "Compte créé. Termine ton inscription en choisissant un pseudo.";
        pendingDestination = "home";
        go("gains");
      } else {
        const destination = pendingDestination;
        pendingDestination = "home";
        go(destination);
      }
    } else if (up) {
      m.textContent =
        "Compte créé. Vérifie ton e-mail et confirme ton inscription avant de te connecter.";
    } else {
      m.textContent = "Connexion réussie.";
    }
  } catch (e) {
    m.textContent = e.message || "Une erreur est survenue. Réessaie.";
  }
}
$("#aFg").onclick = async (e) => {
  e.preventDefault();
  const email = $("#aE").value.trim(),
    m = $("#aMsg");
  if (!email) {
    m.textContent =
      "Entre ton e-mail ci-dessus, puis touche à nouveau « Mot de passe oublié ? ».";
    return;
  }
  m.textContent = "Envoi du lien…";
  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + location.pathname,
    });
    m.textContent = error
      ? error.message
      : "Si cette adresse correspond à un compte, un e-mail de réinitialisation va être envoyé. Vérifie aussi les spams.";
  } catch (err) {
    m.textContent = err.message || "Impossible d’envoyer l’e-mail. Réessaie.";
  }
};
$("#chPw").onclick = () => {
  $("#nMsg").textContent = "";
  go("pw");
};
$("#nSave").onclick = async () => {
  const v = $("#nP").value,
    m = $("#nMsg");
  if (v.length < 6) {
    m.textContent = "6 caractères minimum.";
    return;
  }
  m.textContent = "Mise à jour…";
  try {
    const { error } = await sb.auth.updateUser({ password: v });
    if (error) {
      m.textContent = error.message;
      return;
    }
    $("#nP").value = "";
    m.textContent = "Mot de passe modifié avec succès.";
  } catch (e) {
    m.textContent = e.message || "Impossible de modifier le mot de passe.";
  }
};
$("#aIn").onclick = () => auth(false);
$("#aUp").onclick = () => auth(true);
$("#authBtn").onclick = async () => {
  if (!uid) {
    go("auth");
    return;
  }
  try {
    const { error } = await sb.auth.signOut();
    if (error) alert("Impossible de fermer la session : " + error.message);
  } catch (e) {
    alert("Impossible de fermer la session : " + (e.message || e));
  }
};
(async () => {
  if (!window.supabase || SB_URL.startsWith("COLLE")) {
    const off = $("#off");
    if (off) off.hidden = false;
    render();
    return;
  }
  sb = supabase.createClient(SB_URL, SB_KEY);
  db = {
    collection: (k) => ({
      onSnapshot: (f) => {
        (L[k] = L[k] || []).push(f);
        load(k);
      },
      doc: (id) => ({
        set: (d) => w(sb.from("docs").upsert({ coll: k, id, data: d }), k),
        update: async (d) => {
          const { data: r } = await sb
            .from("docs")
            .select("data")
            .eq("coll", k)
            .eq("id", id)
            .maybeSingle();
          await w(
            sb
              .from("docs")
              .upsert({ coll: k, id, data: { ...(r && r.data), ...d } }),
            k,
          );
        },
        delete: () => w(sb.from("docs").delete().eq("coll", k).eq("id", id), k),
        get: async () => {
          const { data: r } = await sb
            .from("docs")
            .select("data")
            .eq("coll", k)
            .eq("id", id)
            .maybeSingle();
          return { exists: !!r, data: () => r && r.data };
        },
      }),
    }),
  };
  sb.auth.onAuthStateChange((ev, se) =>
    setTimeout(() => {
      sess(se);
      if (ev === "PASSWORD_RECOVERY") go("pw");
    }, 0),
  );
  const {
    data: { session },
  } = await sb.auth.getSession();
  sub("campaigns", "camps");
  sub("clips", "clips");
  sub("submissions", "subs");
  sub("clippers", "cl");
  sub("payouts", "pay");
  await sess(session);
  setInterval(() => Object.keys(L).forEach(load), 20000);
})();
