#!/usr/bin/env node
/**
 * Script de optimización de imágenes para Luxury Aesthetics.
 * Genera variantes responsivas (400w, 800w, 1000w) en AVIF y WebP
 * para fotos del portafolio y la sección "Sobre mí".
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const WIDTHS = [400, 800];
const AVIF_OPTIONS = { quality: 75, effort: 4 };
const WEBP_OPTIONS = { quality: 80, effort: 4 };

const TASKS = [
  {
    name: 'Portafolio',
    dir: path.join(__dirname, '..', 'public', 'img', 'portafolio'),
    items: [
      'ceja-design',
      'flores-3d',
      'francesa-conchas',
      'henna-cejas',
      'marmol-dorado',
      'minimal-lineas',
      'pestanas-pelo-a-pelo',
      'pestanas',
    ],
    aliases: {
      'pestanas-pelo-a-pelo': 'pestañas-pelo-a-pelo',
      'pestanas': 'pestañas',
    },
  },
  {
    name: 'Sobre mí',
    dir: path.join(__dirname, '..', 'public', 'img', 'sobre-mi'),
    items: ['angelica'],
    aliases: {},
  },
];

async function processItem(dir, base, aliases, results) {
  let sourceFile = path.join(dir, `${base}.avif`);
  if (!fs.existsSync(sourceFile) && aliases[base]) {
    const aliasSource = path.join(dir, `${aliases[base]}.avif`);
    if (fs.existsSync(aliasSource)) sourceFile = aliasSource;
  }
  if (!fs.existsSync(sourceFile)) {
    const jpgSource = path.join(dir, `${base}.jpg`);
    if (fs.existsSync(jpgSource)) sourceFile = jpgSource;
  }

  if (!fs.existsSync(sourceFile)) {
    console.warn(`⚠️  No se encontró imagen base para ${base} en ${dir}`);
    return;
  }

  const sourceStats = fs.statSync(sourceFile);
  console.log(`📸 Procesando: ${base} (${path.basename(sourceFile)}, ${(sourceStats.size / 1024).toFixed(1)} KB)`);

  const avifFull = path.join(dir, `${base}.avif`);
  if (sourceFile !== avifFull || !fs.existsSync(avifFull)) {
    await sharp(sourceFile).resize(1000).avif(AVIF_OPTIONS).toFile(avifFull);
  }
  const webpFull = path.join(dir, `${base}.webp`);
  await sharp(sourceFile).resize(1000).webp(WEBP_OPTIONS).toFile(webpFull);

  for (const w of WIDTHS) {
    const avifPath = path.join(dir, `${base}-${w}.avif`);
    const webpPath = path.join(dir, `${base}-${w}.webp`);
    await sharp(sourceFile).resize(w).avif(AVIF_OPTIONS).toFile(avifPath);
    await sharp(sourceFile).resize(w).webp(WEBP_OPTIONS).toFile(webpPath);
  }

  if (aliases[base]) {
    const alias = aliases[base];
    fs.copyFileSync(avifFull, path.join(dir, `${alias}.avif`));
    fs.copyFileSync(webpFull, path.join(dir, `${alias}.webp`));
    for (const w of WIDTHS) {
      fs.copyFileSync(path.join(dir, `${base}-${w}.avif`), path.join(dir, `${alias}-${w}.avif`));
      fs.copyFileSync(path.join(dir, `${base}-${w}.webp`), path.join(dir, `${alias}-${w}.webp`));
    }
  }

  const avifFullSize = (fs.statSync(avifFull).size / 1024).toFixed(1);
  const webpFullSize = (fs.statSync(webpFull).size / 1024).toFixed(1);
  const avif400Size = (fs.statSync(path.join(dir, `${base}-400.avif`)).size / 1024).toFixed(1);
  const webp400Size = (fs.statSync(path.join(dir, `${base}-400.webp`)).size / 1024).toFixed(1);
  const avif800Size = (fs.statSync(path.join(dir, `${base}-800.avif`)).size / 1024).toFixed(1);
  const webp800Size = (fs.statSync(path.join(dir, `${base}-800.webp`)).size / 1024).toFixed(1);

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

async function optimize() {
  console.log('🚀 Optimizando imágenes con Sharp...\n');

  const results = [];
  for (const task of TASKS) {
    if (!fs.existsSync(task.dir)) continue;
    console.log(`📁 Sección: ${task.name}`);
    for (const item of task.items) {
      await processItem(task.dir, item, task.aliases || {}, results);
    }
    console.log('');
  }

  console.log('✅ Resumen de optimización:');
  console.table(results);
  console.log('✨ Todas las imágenes optimizadas para múltiples viewports y formatos.\n');
}

optimize().catch((err) => {
  console.error('Error durante la optimización:', err);
  process.exit(1);
});
