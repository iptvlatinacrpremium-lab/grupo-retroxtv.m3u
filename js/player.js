/**
 * Motor de reproducción: aplica el decodificador elegido (HW, HW+ o HLS)
 * a la URL del canal y reporta el estado a la interfaz.
 */
import { getDecoder, hlsConfig } from "./decoders.js";
import { isHlsUrl } from "./m3u.js";

const HLS_CDN = "https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js";
let hlsLoader = null;

function loadHlsLib() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (hlsLoader) return hlsLoader;
  hlsLoader = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = HLS_CDN;
    script.onload = () => (window.Hls ? resolve(window.Hls) : reject(new Error("Motor HLS no disponible")));
    script.onerror = () => reject(new Error("No se pudo cargar el motor HLS"));
    document.head.appendChild(script);
  });
  return hlsLoader;
}

export class Player {
  constructor(video, { onStatus = () => {} } = {}) {
    this.video = video;
    this.onStatus = onStatus;
    this.channel = null;
    this.decoderId = "hw";
    this.hls = null;
    this.engineLabel = "";

    // El estado "reproduciendo" solo se declara cuando el video realmente avanza.
    this.video.addEventListener("playing", () => {
      const muted = this.video.muted ? " · silenciado" : "";
      this.report("playing", `${this.engineLabel}${muted}`);
    });
    this.video.addEventListener("waiting", () => {
      if (this.engineLabel) this.report("buffering", this.engineLabel);
    });
    this.video.addEventListener("error", () => {
      if (!this.hls) this.report("error", "No se pudo abrir el stream");
    });
  }

  report(state, detail = "") {
    this.onStatus({ state, detail, decoder: getDecoder(this.decoderId), channel: this.channel });
  }

  get isNativeHls() {
    return this.video.canPlayType("application/vnd.apple.mpegurl") !== "";
  }

  async play(channel, decoderId = this.decoderId, { resumeAt = 0 } = {}) {
    this.destroyEngine();
    this.channel = channel;
    this.decoderId = decoderId;
    this.engineLabel = "";
    const decoder = getDecoder(decoderId);
    const url = channel.url;
    this.report("loading", `Iniciando con decodificador ${decoder.label}…`);

    try {
      if (location.protocol === "https:" && channel.url.startsWith("http://")) {
        throw new Error("Este canal usa http:// y el navegador lo bloquea desde https://");
      }
      if (!isHlsUrl(channel.url)) {
        this.playDirect(url, resumeAt);
        return;
      }
      const Hls = await loadHlsLib().catch(() => null);
      if (Hls && Hls.isSupported()) {
        this.playHls(Hls, url, decoder, resumeAt);
      } else if (this.isNativeHls) {
        this.playNative(url, resumeAt);
      } else {
        throw new Error("Este navegador no soporta HLS");
      }
    } catch (error) {
      this.report("error", error.message || "Error de reproducción");
    }
  }

  playHls(Hls, url, decoder, resumeAt) {
    const headers = {};
    const opts = this.channel?.options || {};
    if (opts["http-user-agent"]) headers["User-Agent"] = opts["http-user-agent"];
    if (opts["http-referrer"]) headers["Referer"] = opts["http-referrer"];

    this.engineLabel = `hls.js · ${decoder.title}`;
    this.hls = new Hls({
      ...hlsConfig(decoder),
      xhrSetup: (xhr) => {
        for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
      },
    });

    let recovered = false;
    this.hls.on(Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal) return;
      if (!recovered && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
        recovered = true;
        this.hls.startLoad();
        return;
      }
      this.report("error", data.details || "Stream no disponible");
    });
    this.hls.on(Hls.Events.MANIFEST_PARSED, () => {
      this.seekTo(resumeAt);
      this.report("loading", `Manifiesto listo · ${decoder.label}`);
    });

    this.hls.loadSource(url);
    this.hls.attachMedia(this.video);
    this.hls.on(Hls.Events.MEDIA_ATTACHED, () => {
      this.seekTo(resumeAt);
      this.attemptPlay();
    });
  }

  playNative(url, resumeAt) {
    this.engineLabel = "HLS nativo del navegador";
    this.video.src = url;
    this.seekTo(resumeAt);
    this.attemptPlay();
    this.report("loading", this.engineLabel);
  }

  playDirect(url, resumeAt) {
    this.engineLabel = "Archivo directo (MP4 · MP3 · WebM)";
    this.video.src = url;
    this.seekTo(resumeAt);
    this.attemptPlay();
    this.report("loading", this.engineLabel);
  }

  /** Reproduce y, si el navegador bloquea el autoplay con sonido, reintenta en silencio. */
  async attemptPlay() {
    try {
      await this.video.play();
    } catch (error) {
      if (error?.name !== "NotAllowedError") {
        this.report("error", "No se pudo abrir el stream");
        return;
      }
      this.video.muted = true;
      try {
        await this.video.play();
        this.engineLabel = `${this.engineLabel} · silenciado`;
      } catch {
        this.report("error", "El navegador bloqueó la reproducción automática");
      }
    }
  }

  seekTo(seconds) {
    if (seconds > 0) this.video.currentTime = seconds;
  }

  /** Cambia el decodificador conservando canal y posición. */
  async switchDecoder(decoderId) {
    if (!this.channel) {
      this.decoderId = decoderId;
      this.report("idle");
      return;
    }
    const resumeAt = Number.isFinite(this.video.currentTime) ? this.video.currentTime : 0;
    await this.play(this.channel, decoderId, { resumeAt });
  }

  destroyEngine() {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
    this.video.removeAttribute("src");
    this.video.load();
  }

  stop() {
    this.destroyEngine();
    this.channel = null;
    this.report("idle");
  }
}
