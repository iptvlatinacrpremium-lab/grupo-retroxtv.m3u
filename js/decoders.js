/**
 * Perfiles de decodificación del reproductor interno.
 * Cada perfil traduce la selección del usuario (HW / HW+ / HLS) a la
 * configuración real del motor de reproducción.
 */
export const DECODERS = {
  hw: {
    id: "hw",
    label: "HW",
    title: "Decodificación por hardware",
    hint: "Usa el decodificador de hardware del equipo (GPU). Ideal para equipos modernos con HLS estable.",
    hls: {
      enableWorker: true,
      lowLatencyMode: false,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      backBufferLength: 30,
    },
  },
  hwplus: {
    id: "hwplus",
    label: "HW+",
    title: "Hardware Plus (baja latencia)",
    hint: "Hardware con ajustes agresivos de baja latencia y precarga de fragmentos. Recomendado para directos.",
    hls: {
      enableWorker: true,
      lowLatencyMode: true,
      maxBufferLength: 20,
      maxMaxBufferLength: 40,
      backBufferLength: 90,
      startFragPrefetch: true,
      maxLiveSyncPlaybackRate: 1.5,
      abrEwmaFastLive: 3,
      abrEwmaSlowLive: 9,
    },
  },
  hls: {
    id: "hls",
    label: "HLS",
    title: "HLS por software / nativo",
    hint: "Máxima compatibilidad: decodificación por software con buffers amplios. Úsalo si HW o HW+ fallan.",
    software: true,
    hls: {
      enableWorker: false,
      lowLatencyMode: false,
      maxBufferLength: 60,
      maxMaxBufferLength: 120,
      backBufferLength: 60,
      testBandwidth: true,
      startLevel: -1,
    },
  },
};

export function getDecoder(id) {
  return DECODERS[id] || DECODERS.hw;
}

/** Configuración hls.js resultante del perfil elegido. */
export function hlsConfig(decoder) {
  return {
    enableHardwareAcceleration: !decoder.software,
    ...decoder.hls,
  };
}
