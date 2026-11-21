#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const DIR = path.join(__dirname, '..', 'public', 'img', 'portafolio');

// - 400w: móviles (1 columna o pantallas pequeñas)
// - 800w: tablets y cuadrícula estándar en desktop (hasta 2x retina de 380px)
const WIDTHS = [400, 800];

const AVIF_OPTIONS = { quality: 75, effort: 4 };
const WEBP_OPTIONS = { quality: 80, effort: 4 };

const BASE_NAMES = [
  'ceja-design',
  'flores-3d',
  'francesa-conchas',
  'henna-cejas',
  'marmol-dorado',
  'minimal-lineas',
  'pestanas-pelo-a-pelo',
  'pestanas',
];

// Mapeos con caracteres especiales para compatibilidad
const ALIASES = {
  'pestanas-pelo-a-pelo': 'pestañas-pelo-a-pelo',
  'pestanas': 'pestañas',
};

async function optimize() {
  console.log('🚀 Optimizando imágenes del portafolio con Sharp...\n');

  if (!fs.existsSync(DIR)) {
    console.error(`❌ Directorio no encontrado: ${DIR}`);
    process.exit(1);
  }

  const results = [];

  for (const base of BASE_NAMES) {
    let sourceFile = path.join(DIR, `${base}.avif`);
    if (!fs.existsSync(sourceFile) && ALIASES[base]) {
      const aliasSource = path.join(DIR, `${ALIASES[base]}.avif`);
      if (fs.existsSync(aliasSource)) {
        sourceFile = aliasSource;
      }
    }
    if (!fs.existsSync(sourceFile)) {
      const jpgSource = path.join(DIR, `${base}.jpg`);
      if (fs.existsSync(jpgSource)) sourceFile = jpgSource;
    }

    if (!fs.existsSync(sourceFile)) {
      console.warn(`⚠️  No se encontró imagen base para ${base}`);
      continue;
    }

    const sourceStats = fs.statSync(sourceFile);
    console.log(`📸 Procesando: ${base} (fuente: ${path.basename(sourceFile)}, ${(sourceStats.size / 1024).toFixed(1)} KB)`);

    // 1. Asegurar versión base en AVIF y WebP de tamaño completo (1000px)
    const avifFull = path.join(DIR, `${base}.avif`);
    if (sourceFile !== avifFull || !fs.existsSync(avifFull)) {
      await sharp(sourceFile).resize(1000).avif(AVIF_OPTIONS).toFile(avifFull);
    }
    const webpFull = path.join(DIR, `${base}.webp`);
    await sharp(sourceFile).resize(1000).webp(WEBP_OPTIONS).toFile(webpFull);

    // 2. Generar tamaños reducidos para viewports responsivos
    for (const w of WIDTHS) {
      const avifPath = path.join(DIR, `${base}-${w}.avif`);
      const webpPath = path.join(DIR, `${base}-${w}.webp`);

      await sharp(sourceFile).resize(w).avif(AVIF_OPTIONS).toFile(avifPath);
      await sharp(sourceFile).resize(w).webp(WEBP_OPTIONS).toFile(webpPath);
    }

    // 3. Si tiene alias (pestañas con tilde), sincronizar para evitar enlaces rotos
    if (ALIASES[base]) {
      const alias = ALIASES[base];
      fs.copyFileSync(avifFull, path.join(DIR, `${alias}.avif`));
      fs.copyFileSync(webpFull, path.join(DIR, `${alias}.webp`));
      for (const w of WIDTHS) {
        fs.copyFileSync(path.join(DIR, `${base}-${w}.avif`), path.join(DIR, `${alias}-${w}.avif`));
        fs.copyFileSync(path.join(DIR, `${base}-${w}.webp`), path.join(DIR, `${alias}-${w}.webp`));
      }
    }

    const avifFullSize = (fs.statSync(avifFull).size / 1024).toFixed(1);
    const webpFullSize = (fs.statSync(webpFull).size / 1024).toFixed(1);
    const avif400Size = (fs.statSync(path.join(DIR, `${base}-400.avif`)).size / 1024).toFixed(1);
    const webp400Size = (fs.statSync(path.join(DIR, `${base}-400.webp`)).size / 1024).toFixed(1);
    const avif800Size = (fs.statSync(path.join(DIR, `${base}-800.avif`)).size / 1024).toFixed(1);
    const webp800Size = (fs.statSync(path.join(DIR, `${base}-800.webp`)).size / 1024).toFixed(1);

    results.push({
      item: base,
      '400w AVIF': `${avif400Size} KB`,
      '400w WebP': `${webp400Size} KB`,
      '800w AVIF': `${avif800Size} KB`,
      '800w WebP': `${webp800Size} KB`,
      '1000w AVIF': `${avifFullSize} KB`,
      '1000w WebP': `${webpFullSize} KB`,
    });
  }

  console.log('\n✅ Resumen de optimización:');
  console.table(results);
  console.log('✨ Todas las imágenes optimizadas para múltiples viewports y formatos.\n');
}

optimize().catch((err) => {
  console.error('Error durante la optimización:', err);
  process.exit(1);
});
