/**
 * Motor de listas M3U / M3U8.
 * Extrae nombre, logo, grupo y URL de cada canal y resuelve la descarga de la
 * lista (con reintento automático a través de proxies CORS).
 */

const PROXIES = [
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
];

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

/** Descarga texto: directo primero y, si el navegador bloquea por CORS, vía proxy. */
export async function fetchText(url, { proxy = false } = {}) {
  const attempts = proxy ? PROXIES.map((build) => build(url)) : [url, ...PROXIES.map((build) => build(url))];
  let lastError;

  for (const target of attempts) {
    try {
      const response = await fetch(target, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("No se pudo descargar la lista");
}

/** Carga y normaliza una lista M3U desde una URL. */
export async function loadPlaylist(url, { proxy = false } = {}) {
  const text = await fetchText(url, { proxy });
  const channels = parseM3U(text);
  return { channels, url, count: channels.length };
}

/** URL del stream lista para reproducir (proxy opcional para fuentes sin CORS). */
export function streamUrl(url, { proxy = false } = {}) {
  return proxy ? PROXIES[0](url) : url;
}
