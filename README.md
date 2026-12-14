# GRUPO RETROTV CR · Reproductor multimedia web interno

Reproductor web para la lista M3U del grupo, con selector de decodificación
**HW**, **HW+** y **HLS** conectado al motor de canales.

## Uso

Abre `index.html` desde cualquier servidor estático (necesita `http://` o `https://`,
no funciona con `file://` porque el motor carga módulos ES).

```sh
python3 -m http.server 3000
```

La lista por defecto es:

```
https://raw.githubusercontent.com/iptvlatinacrpremium-lab/grupo-retroxtv.m3u/refs/heads/main/grupo-retroxtv.m3u
```

Puedes pegar otra URL M3U en el campo **Lista M3U** y pulsar **Cargar**.

## Decodificadores

| Modo | Motor | Cuándo usarlo |
| --- | --- | --- |
| **HW** | hls.js con aceleración por hardware (GPU) | Equipos modernos con HLS estable |
| **HW+** | hls.js con aceleración por hardware, baja latencia y precarga de fragmentos | Directos que se cortan o van con retraso |
| **HLS** | hls.js por software con buffers amplios (o HLS nativo si el navegador no soporta MSE) | Máxima compatibilidad |

Al cambiar de decodificador el canal se reinicia conservando la posición.
Si el navegador bloquea el autoplay con sonido, el reproductor arranca
silenciado y puedes activar el audio en los controles.

El interruptor **Proxy CORS** reintenta la lista y los archivos directos a través
de un proxy público cuando la fuente no envía cabeceras CORS.

## Estructura

- `index.html` — interfaz del reproductor.
- `css/styles.css` — tema visual del grupo.
- `js/m3u.js` — motor de listas M3U/M3U8 y descarga con reintento por proxy.
- `js/decoders.js` — perfiles de decodificación HW / HW+ / HLS.
- `js/player.js` — motor de reproducción y cambio de decodificador en caliente.
- `js/app.js` — interfaz: canales, búsqueda, estado y persistencia.
