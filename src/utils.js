/** Helpers purs, sans accès à la base ni au state global. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) =>
  Array.from(root.querySelectorAll(selector));

export const esc = (value) =>
  String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

export const fc = (value) =>
  Math.round(Number(value) || 0).toLocaleString("fr-FR") + " FCFA";

export const fv = (value) => {
  const n = Number(value) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(2).replace(".", ",") + " M";
  if (n >= 1e4) return Math.round(n / 1e3) + " k";
  return n.toLocaleString("fr-FR");
};

export const rid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Valide et normalise une URL avant stockage ou affichage. */
export const httpUrl = (value) => {
  try {
    const url = new URL(String(value).trim());
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

/** Accepte un timestamp numérique (bigint) ou une date ISO PostgreSQL. */
const asDate = (value) => {
  if (value == null || value === "") return null;
  const text = String(value);
  const numeric = /^\d+$/.test(text) ? Number(text) : Date.parse(text);
  return Number.isFinite(numeric) ? new Date(numeric) : null;
};

export const dateFr = (value) =>
  asDate(value)?.toLocaleDateString("fr-FR") || "—";

export const dateTimeFr = (value) =>
  asDate(value)?.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) || "—";

export const timeOf = (value) => asDate(value)?.getTime() || 0;

/** Compresse une image en JPEG avant envoi dans Supabase Storage. */
export async function shrink(file, max = 1000) {
  let source;
  if (typeof createImageBitmap === "function") {
    source = await createImageBitmap(file);
  } else {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        img._objectUrl = objectUrl;
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Image illisible."));
      };
      img.src = objectUrl;
    });
  }

  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  const scale = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);

  if (typeof source.close === "function") source.close();
  if (source._objectUrl) URL.revokeObjectURL(source._objectUrl);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Image invalide."))),
      "image/jpeg",
      0.82,
    );
  });
}
