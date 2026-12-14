/**
 * Motor de listas M3U / M3U8.
 * Extrae nombre, logo, grupo y URL de cada canal y resuelve la descarga de la
 * lista (con reintento automático a través de proxies CORS).
 */

const PROXIES = [
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
];

const TIMEOUT_MS = 6000;

const ATTR_RE = /([\w-]+)="([^"]*)"/g;

function parseAttributes(line) {
  const attrs = {};
  let match;
  ATTR_RE.lastIndex = 0;
  while ((match = ATTR_RE.exec(line)) !== null) {
    attrs[match[1].toLowerCase()] = match[2];
  }
  return attrs;
}

function nameFromLine(line) {
  const comma = line.indexOf(",");
  return comma === -1 ? "" : line.slice(comma + 1).trim();
}

/**
 * Convierte el texto de una lista en un arreglo de canales.
 * Las entradas sin URL (como las vacías de la lista del grupo) se descartan.
 */
export function parseM3U(text) {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const channels = [];
  const seen = new Set();
  let pending = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF")) {
      const attrs = parseAttributes(line);
      pending = {
        name: nameFromLine(line),
        logo: attrs["tvg-logo"] || "",
        group: attrs["group-title"] || "",
        options: {},
      };
      continue;
    }

    if (line.startsWith("#EXTVLCOPT") && pending) {
      const [key, ...rest] = line.replace("#EXTVLCOPT:", "").split("=");
      if (key) pending.options[key.trim()] = rest.join("=").trim();
      continue;
    }

    if (line.startsWith("#")) continue;

    const url = line;
    if (!/^[a-z][\w+.-]*:\/\//i.test(url)) {
      pending = null;
      continue;
    }

    const name = pending?.name || decodeURIComponent(url.split("/").pop() || "Canal");
    if (seen.has(url)) {
      pending = null;
      continue;
    }
    seen.add(url);
    channels.push({
      name,
      logo: pending?.logo || "",
      group: pending?.group || "",
      url,
      options: pending?.options || {},
    });
    pending = null;
  }

  return channels;
}

export function isHlsUrl(url) {
  return /\.m3u8(\?|#|$)/i.test(url);
}

async function getText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Descarga texto: directo primero y, si el navegador bloquea por CORS, vía proxy. */
export async function fetchText(url) {
  const attempts = [url, ...PROXIES.map((build) => build(url))];
  let lastError;

  for (const target of attempts) {
    try {
      return await getText(target);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("No se pudo descargar la lista");
}

/** Comprueba si el enlace de un canal responde y con qué estado. */
export async function checkLink(url, { timeout = 8000 } = {}) {
  if (location.protocol === "https:" && url.startsWith("http://")) {
    return { ok: false, label: "http:// bloqueado", detail: "El navegador bloquea http:// desde https://" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const started = performance.now();

  try {
    const response = await fetch(url, { method: "GET", cache: "no-store", signal: controller.signal });
    response.body?.cancel().catch(() => {});
    const ms = Math.round(performance.now() - started);
    return {
      ok: response.ok,
      label: `HTTP ${response.status}`,
      detail: `${ms} ms · ${response.headers.get("content-type") || "sin tipo"}`,
      status: response.status,
    };
  } catch (error) {
    return {
      ok: false,
      label: error.name === "AbortError" ? "Sin respuesta" : "No accesible",
      detail: error.name === "AbortError" ? `Sin respuesta en ${timeout / 1000} s` : "Bloqueado por CORS o por la red",
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Carga y normaliza una lista M3U desde una URL. */
export async function loadPlaylist(url) {
  const text = await fetchText(url);
  const channels = parseM3U(text);
  return { channels, url, count: channels.length };
}
