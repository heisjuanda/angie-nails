# Fotos del portafolio

Guarda aquí las fotos originales de los trabajos (formato `.avif`, `.webp` o `.jpg`, idealmente 1000×1250 px, vertical 4:5).

Para generar automáticamente todas las variantes responsivas (400w, 800w, 1000w) en formatos modernos AVIF y WebP:

```bash
npm run optimize:portfolio
```

Luego regístralas en la lista `PORTFOLIO` al inicio de `public/js/main.js` usando su ruta base o con extensión:

```js
{ src: "/img/portafolio/marmol-dorado", title: "Set acrílico", category: "unas" },
```

`category` puede ser `unas`, `cejas` o `pestanas`. El sistema generará automáticamente la etiqueta `<picture>` con `srcset`, `sizes`, lazy loading y fallback de error.

Las fotos del hero y del retrato de "Sobre mí" van en `public/img/sobre-mi/`.

