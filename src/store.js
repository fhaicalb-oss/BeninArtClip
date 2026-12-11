/** État global minimal et petit bus d'événements pour découpler les modules. */
import { refreshAll, subscribe } from "./db.js";

export const data = {
  campaigns: [],
  clips: [],
  submissions: [],
  clippers: [],
  payouts: [],
  payinfo: [],
  adminLog: [],
};

export const session = {
  uid: null,
  email: null,
  admin: false,
};

export const ui = {
  filter: "cur",
  rankBy: "v",
  adminTab: "moderation",
  pendingDestination: "home",
};

const listeners = new Map();

export function on(event, callback) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(callback);
  return () => listeners.get(event).delete(callback);
}

export function emit(event, detail) {
  listeners.get(event)?.forEach((callback) => callback(detail));
}

export function initStore() {
  subscribe("campaigns", (rows) => {
    data.campaigns = rows;
    emit("change");
  });
  subscribe("clips", (rows) => {
    data.clips = rows;
    emit("change");
  });
  subscribe("submissions", (rows) => {
    data.submissions = rows;
    emit("change");
  });
  subscribe("clippers", (rows) => {
    data.clippers = rows;
    emit("change");
  });
  subscribe("payouts", (rows) => {
    data.payouts = rows;
    emit("change");
  });
  subscribe("payinfo", (rows) => {
    data.payinfo = rows;
    emit("change");
  });
  subscribe("adminLog", (rows) => {
    data.adminLog = rows;
    emit("change");
  });
}

/** Évite d'afficher des données privées pendant la transition après logout. */
export function clearPrivateData() {
  data.payinfo = [];
  data.payouts = [];
  data.adminLog = [];
  emit("change");
}

export { refreshAll };
