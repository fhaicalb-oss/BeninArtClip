/** Accès Supabase : client, abonnements Realtime, auth et RPC. */
import { createClient } from "@supabase/supabase-js";
import { AUTH_REDIRECT, SB_KEY, SB_URL } from "./config.js";
import { rid, shrink } from "./utils.js";

export const TABLES = Object.freeze({
  campaigns: "campaigns",
  clips: "clips",
  submissions: "submissions",
  clippers: "clippers",
  payouts: "payouts",
  payinfo: "payinfo",
  adminLog: "admin_log",
});

let client = null;
const channels = new Map();
const callbacks = new Map(
  Object.keys(TABLES).map((key) => [key, new Set()]),
);

export const isReady = () => Boolean(client);
export const getClient = () => client;

export function initClient() {
  if (client) return client;
  client = createClient(SB_URL, SB_KEY, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}

async function refresh(key) {
  const listeners = callbacks.get(key);
  if (!listeners?.size) return;
  const { data, error } = await client.from(TABLES[key]).select("*");
  if (error) {
    // Le journal est optionnel tant que supabase/admin_audit.sql n'est pas appliqué.
    if (key !== "adminLog") {
      console.error(`[db] lecture de ${key} :`, error.message);
    }
    return;
  }
  listeners.forEach((fn) => fn(data ?? []));
}

export async function refreshAll() {
  await Promise.all(Object.keys(TABLES).map(refresh));
}

/** Abonnement Realtime + chargement initial. Retourne une fonction de désabonnement. */
export function subscribe(key, onChange) {
  const listeners = callbacks.get(key);
  if (!listeners) throw new Error(`Collection inconnue : ${key}`);
  listeners.add(onChange);

  if (!channels.has(key)) {
    const channel = client
      .channel(`realtime:${key}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: TABLES[key] },
        () => refresh(key),
      )
      .subscribe();
    channels.set(key, channel);
  }

  refresh(key);
  return () => listeners.delete(onChange);
}

/* ------------------------------------------------------------------ auth */

export async function getSession() {
  const { data } = await client.auth.getSession();
  return data?.session ?? null;
}

export function onAuthChange(callback) {
  return client.auth.onAuthStateChange((event, session) =>
    callback(event, session),
  );
}

export const signIn = (email, password) =>
  client.auth.signInWithPassword({ email, password });

export const signUp = (email, password) =>
  client.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: AUTH_REDIRECT },
  });

export const signOut = () => client.auth.signOut();

export const resetPassword = (email) =>
  client.auth.resetPasswordForEmail(email, { redirectTo: AUTH_REDIRECT });

export const updatePassword = (password) =>
  client.auth.updateUser({ password });

/** Vérification d'admin côté serveur (fonction SECURITY DEFINER, voir schema.sql). */
export async function amIAdmin() {
  const { data, error } = await client.rpc("am_i_admin");
  if (error) throw error;
  return Boolean(data);
}

/* ----------------------------------------------------------- lecture/écriture */

export async function insert(table, row) {
  const { error } = await client.from(table).insert(row);
  if (error) throw error;
}

export async function upsert(table, row) {
  const { error } = await client.from(table).upsert(row);
  if (error) throw error;
}

export async function updateWhere(table, column, value, patch) {
  const { error } = await client.from(table).update(patch).eq(column, value);
  if (error) throw error;
}

export async function deleteWhere(table, column, value) {
  const { error } = await client.from(table).delete().eq(column, value);
  if (error) throw error;
}

export async function callRpc(name, args = {}) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data;
}

export async function uploadCampaignImage(file) {
  const blob = await shrink(file);
  const name = `${rid()}.jpg`;
  const bucket = client.storage.from("campaigns");
  const { error } = await bucket.upload(name, blob, {
    contentType: "image/jpeg",
  });
  if (error) throw error;
  return bucket.getPublicUrl(name).data.publicUrl;
}
