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

El botón **Verificar enlaces de los canales** comprueba en JavaScript cada URL de la
lista y marca el canal con su estado (`HTTP 200`, `No accesible`, `http:// bloqueado`),
más un resumen `n/m enlaces responden` en el pie.

## Decodificadores

| Modo | Motor | Cuándo usarlo |
| --- | --- | --- |
| **HW** | hls.js con aceleración por hardware (GPU) | Equipos modernos con HLS estable |
| **HW+** | hls.js con aceleración por hardware, baja latencia y precarga de fragmentos | Directos que se cortan o van con retraso |
| **HLS** | hls.js por software con buffers amplios (o HLS nativo si el navegador no soporta MSE) | Máxima compatibilidad |

Al cambiar de decodificador el canal se reinicia conservando la posición.
Si el navegador bloquea el autoplay con sonido, el reproductor arranca
silenciado y puedes activar el audio en los controles.

Los streams se reproducen siempre directo. Si la lista M3U remota no responde
(por ejemplo GitHub devuelve 403 por límite de peticiones), el reproductor usa la
copia `grupo-retroxtv.m3u` del repositorio y lo indica en el pie.

## Publicación permanente (GitHub Pages)

El reproductor es un sitio estático, así que se publica desde `main` sin servidor propio:

1. En GitHub: **Settings → Pages → Source: GitHub Actions**.
2. Cada push a `main` ejecuta `.github/workflows/pages.yml` y publica el reproductor en
   `https://<usuario>.github.io/<repositorio>/`.

Al estar publicado en `https://`, los canales cuyo stream es `http://` quedan bloqueados
por el navegador (contenido mixto) y el reproductor lo avisa al seleccionarlos.

## Estructura

- `index.html` — interfaz del reproductor.
- `css/styles.css` — tema visual del grupo.
- `js/m3u.js` — motor de listas M3U/M3U8 y descarga con reintento por proxy.
- `js/decoders.js` — perfiles de decodificación HW / HW+ / HLS.
- `js/player.js` — motor de reproducción y cambio de decodificador en caliente.
- `js/app.js` — interfaz: canales, búsqueda, estado y persistencia.
