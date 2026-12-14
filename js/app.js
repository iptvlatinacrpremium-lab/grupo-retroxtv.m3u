/**
 * Interfaz del reproductor: lista de canales, selector de decodificación
 * (HW / HW+ / HLS) y estado del motor.
 */
import { loadPlaylist, checkLink } from "./m3u.js";
import { DECODERS, getDecoder } from "./decoders.js";
import { Player } from "./player.js";

const DEFAULT_PLAYLIST =
  "https://raw.githubusercontent.com/iptvlatinacrpremium-lab/grupo-retroxtv.m3u/refs/heads/main/grupo-retroxtv.m3u";
const LOCAL_PLAYLIST = "grupo-retroxtv.m3u";
const STORAGE_KEY = "retrotv-player";

const els = {
  list: document.getElementById("channel-list"),
  count: document.getElementById("channel-count"),
  search: document.getElementById("channel-search"),
  playlistUrl: document.getElementById("playlist-url"),
  loadButton: document.getElementById("load-playlist"),
  verifyButton: document.getElementById("verify-links"),
  video: document.getElementById("video"),
  overlay: document.getElementById("stage-overlay"),
  overlayTitle: document.getElementById("overlay-title"),
  overlaySub: document.getElementById("overlay-sub"),
  status: document.getElementById("engine-status"),
  statusText: document.getElementById("engine-status-text"),
  picker: document.getElementById("decoder-picker"),
  hint: document.getElementById("decoder-hint"),
  nowPlaying: document.getElementById("now-playing"),
  nowPlayingDetail: document.getElementById("now-playing-detail"),
  playlistMeta: document.getElementById("playlist-meta"),
};

const saved = readSaved();
const state = {
  channels: [],
  activeUrl: "",
  filter: "",
  linkStatus: {},
  decoder: saved.decoder in DECODERS ? saved.decoder : "hw",
};

const player = new Player(els.video, { onStatus: renderStatus });

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function persist(patch) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readSaved(), ...patch }));
  } catch {
    /* almacenamiento no disponible */
  }
}

/* ------------------------------- Canales -------------------------------- */

function visibleChannels() {
  const term = state.filter.trim().toLowerCase();
  if (!term) return state.channels;
  return state.channels.filter((channel) =>
    `${channel.name} ${channel.group}`.toLowerCase().includes(term)
  );
}

function renderChannels() {
  const channels = visibleChannels();
  els.count.textContent = String(state.channels.length);
  els.list.innerHTML = "";

  if (!channels.length) {
    els.list.innerHTML = `<li class="empty">${
      state.channels.length ? "Ningún canal coincide con la búsqueda" : "La lista no contiene canales"
    }</li>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  channels.forEach((channel, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "channel" + (channel.url === state.activeUrl ? " active" : "");
    button.innerHTML = `
      <span class="channel-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="channel-thumb">${channel.logo ? `<img src="${escapeAttr(channel.logo)}" alt="" loading="lazy" />` : ""}</span>
      <span class="channel-body">
        <span class="channel-name">${escapeHtml(channel.name)}</span>
        <span class="channel-meta">${channel.group ? escapeHtml(channel.group) : "En directo"}</span>
      </span>
      ${linkBadge(channel.url)}`;
    button.addEventListener("click", () => selectChannel(channel));
    item.appendChild(button);
    fragment.appendChild(item);
  });
  els.list.appendChild(fragment);
}

function linkBadge(url) {
  const result = state.linkStatus[url];
  if (!result) return "";
  return `<span class="link-badge ${result.ok ? "ok" : "fail"}" title="${escapeAttr(result.detail || "")}">${escapeHtml(result.label)}</span>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

async function selectChannel(channel) {
  state.activeUrl = channel.url;
  els.nowPlaying.textContent = channel.name;
  renderChannels();
  await player.play(channel, state.decoder);
}

/* ------------------------- Verificación de enlaces ----------------------- */

async function verifyLinks() {
  if (!state.channels.length) return;
  els.verifyButton.disabled = true;
  els.verifyButton.textContent = "Verificando…";
  state.linkStatus = {};
  renderChannels();

  const queue = [...state.channels];
  let ok = 0;
  const worker = async () => {
    while (queue.length) {
      const channel = queue.shift();
      const result = await checkLink(channel.url);
      state.linkStatus[channel.url] = result;
      if (result.ok) ok += 1;
      renderChannels();
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));

  els.verifyButton.disabled = false;
  els.verifyButton.textContent = "Verificar enlaces de los canales";
  els.playlistMeta.textContent = `${ok}/${state.channels.length} enlaces responden`;
}

/* ------------------------------ Lista M3U ------------------------------- */

function applyPlaylist(result, source, requestedUrl) {
  state.channels = result.channels;
  state.activeUrl = "";
  state.linkStatus = {};
  els.playlistUrl.value = requestedUrl;
  els.playlistMeta.textContent = `${result.count} canal(es) · ${source}`;
  persist({ playlistUrl: requestedUrl });
  renderChannels();
}

async function loadFrom(url) {
  if (!url) return;
  els.loadButton.disabled = true;
  els.loadButton.textContent = "…";
  els.playlistMeta.textContent = "Cargando lista…";

  try {
    const result = await loadPlaylist(url);
    applyPlaylist(result, new URL(url).host, url);
  } catch (error) {
    // Copia del repositorio: mantiene el reproductor operativo si la lista remota falla.
    const localUrl = new URL(LOCAL_PLAYLIST, location.href).href;
    const local = url === localUrl ? null : await loadPlaylist(localUrl).catch(() => null);
    if (local) {
      applyPlaylist(local, "copia local (la lista remota no respondió)", url);
    } else {
      els.playlistMeta.textContent = `No se pudo cargar la lista: ${error.message}`;
      els.list.innerHTML = `<li class="empty">Error al cargar la lista M3U</li>`;
    }
  } finally {
    els.loadButton.disabled = false;
    els.loadButton.textContent = "Cargar";
  }
}

/* ---------------------------- Decodificador ----------------------------- */

function renderDecoderPicker() {
  els.picker.querySelectorAll("button").forEach((button) => {
    button.classList.toggle("active", button.dataset.decoder === state.decoder);
  });
  els.hint.textContent = getDecoder(state.decoder).hint;
}

async function setDecoder(id) {
  if (!DECODERS[id]) return;
  state.decoder = id;
  persist({ decoder: id });
  renderDecoderPicker();
  await player.switchDecoder(id);
}

/* -------------------------------- Estado -------------------------------- */

const STATUS_LABEL = {
  idle: "Motor en espera",
  loading: "Conectando…",
  buffering: "Almacenando en búfer…",
  playing: "Reproduciendo",
  error: "Error de reproducción",
};

function renderStatus({ state: status, detail, decoder, channel }) {
  els.status.dataset.state = status;
  els.statusText.textContent = STATUS_LABEL[status] || status;
  els.overlay.classList.toggle("hidden", status === "playing" || status === "buffering");

  if (channel) {
    els.nowPlaying.textContent = channel.name;
    els.nowPlayingDetail.textContent = `${decoder.label} · ${decoder.title}`;
  } else {
    els.nowPlayingDetail.textContent = "Sin canal activo";
  }

  if (status === "error") {
    els.overlay.classList.remove("hidden");
    els.overlayTitle.textContent = "No se pudo reproducir el canal";
    els.overlaySub.textContent = detail || "Prueba otro decodificador (HW+ o HLS) o revisa la URL del canal";
  } else if (status === "loading" || status === "buffering") {
    els.overlay.classList.remove("hidden");
    els.overlayTitle.textContent = STATUS_LABEL[status];
    els.overlaySub.textContent = detail || "";
  } else if (status === "idle") {
    els.overlay.classList.remove("hidden");
    els.overlayTitle.textContent = "Selecciona un canal para reproducir";
    els.overlaySub.textContent = `Decodificador ${decoder.label} · ${decoder.title}`;
  } else if (status === "playing" && detail) {
    els.statusText.textContent = `Reproduciendo · ${detail}`;
  }
}

/* ------------------------------- Eventos -------------------------------- */

els.loadButton.addEventListener("click", () => loadFrom(els.playlistUrl.value.trim()));
els.verifyButton.addEventListener("click", verifyLinks);
els.playlistUrl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loadFrom(els.playlistUrl.value.trim());
});
els.search.addEventListener("input", () => {
  state.filter = els.search.value;
  renderChannels();
});
els.picker.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-decoder]");
  if (button) setDecoder(button.dataset.decoder);
});

/* -------------------------------- Inicio -------------------------------- */

els.playlistUrl.value = saved.playlistUrl || DEFAULT_PLAYLIST;
renderDecoderPicker();
renderStatus({ state: "idle", detail: "", decoder: getDecoder(state.decoder), channel: null });
loadFrom(els.playlistUrl.value);
