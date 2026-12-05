// Genera el fondo de los marcos de portada (`.hero`): el degradado principal
// de Olibia (celeste y bruma arriba; morado, rojo coral y rosa abajo) y su
// grano.
//
// Van separados a propósito. El color es un campo suave: se guarda reducido
// (`FIELD`, una retícula de 48 x 15 colores) y se amplía sin perder nada, así
// que pesa poco y sirve a cualquier tamaño. El grano es una baldosa chica que
// se repite a su tamaño real: se ve nítido en cualquier pantalla, cosa que no
// pasa si va dentro de una imagen que el navegador estira.
//
// Sale un color por tema: en claro, el degradado tal cual; en oscuro, el mismo
// cielo de noche (la bruma baja a azul profundo y los colores quedan como
// brillos). Es determinista: con la misma semilla salen los mismos archivos.
//
// Uso: node scripts/gen-backdrops.mjs
// Salida: public/backdrops/olibia-light.webp, olibia-dark.webp y grain.png

import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// sharp llega con Next como dependencia opcional; se resuelve desde ahí para
// no sumarle una dependencia al sitio por un script que corre de vez en cuando.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next/package.json'))('sharp');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'backdrops');

// La proporción del degradado de la marca (3,3 a 1).
const WIDTH = 2000;
const HEIGHT = 606;
const GRAIN_SIZE = 256;
const SEED = 7;

// El degradado de la marca, reducido: 15 filas de 48 colores, de arriba abajo.
const FIELD_WIDTH = 48;
const FIELD = [
  'dbb8bed9c4c8d1ccd2c3ccd8b6c9ddb2c9dfb6c9dcbfccdcc7cfdacdd2dacfd3dacfd3dacbd1d9c3ced9b9c9d8adc4d89fbfd894bad68fb8d692b9d69dbed7a8c2d7aac4d7a5c1d89abdd792bad68bb7d684b4d67fb3d67cb0d37bafd37eb2d57fb3d77fb2d580b3d481b3d583b5d585b6d68ab8d693b7d3a4b3cebba8c6cd99bcd889b2da7cabd576aad171a8ca6aa6',
  'dcb7bdd9c3c6d0cad0c2cbd7b1c7dbabc5dcafc6dbb8c9dac3cdd9c8cfdacad0d9cbcfd8cbcfd8c9cfd8c5cdd7bdcad7b5c8d9acc5d9a7c3d9a6c2d8afc5d8bbcad8c1cdd9bfccd9b6c8d7adc5d8a2c1d896bdd88fbad889b7d686b5d588b7d68bb9d88dbad78db9d68db9d68ebad78fbbd792bcd79cbbd5aeb6cfc2a9c6d298bbdb86b1db7babd676aad271a8cc6ca6',
  'dab5bcd9c2c5d2c9cec2c9d4b2c5d8a9c1d7a8c0d7aec0d5b6c1d4bac2d3bdc4d4c2c7d4c4c9d5c5cad5c5ccd7c3ccd7bfcbd7b9c8d7b6c8d8b6c7d8bcc9d7c4cdd8cacfd9ccd0dac8ced9c2cdd9b9cad9adc6d9a2c2d999bed895bcd695bdd699bfd89ec2d99fc1d89ec1d89dc1d99ec2d99fc2d8a6bfd6b4b7cec6a6c3d594b8dc84b0db7aaad674a8d16fa6cc6ba4',
  'd9b1b9dabfc2d4c7c8c6c6cdb4becda7b4c9a1acc49ea4be9fa1bca0a1bda2a4c0a9abc4b2b4c7bbbdccc1c5d1c3c9d4c0c9d5bcc8d5bac8d6bbc9d7c0cbd7c5ced9c8ced8cbd0d9cacfd8c9ced8c8cfdac1cdd8b7cad8adc7d8a6c4d7a5c2d7a7c3d7aec6d8b2c8d7b2c9d8b0c8d7afc8d9afc7d8b3c2d4bfb8cccda4c0d792b7dc83afda7aaad775a9d26ea6cb69a5',
  'd9adb7dbbcbfd7c3c4cbbfc3b9b0bba79daf998aa38d7b9a8473997f729d7f76a28a80a99a8fb1a9a0b9b8b0c1bfbbc8bec1ccbbc4cfb9c5d1bbc8d4bfcbd7c1ccd7c2ccd7c3ccd7c2ccd7c7cdd7cbcfd9cbd0d8c7cfd8c1cdd8bacad7b7c8d6b9c9d7c0cbd7c4ccd5c4cad4c3c8d3c0c7d2bfc5d2c2bfcec9b2c6d39fbcda90b5dc83afd97aa9d674a9d06da7ca68a6',
  'daa9b6dcb8bdd9bfbeceb5b7bb9ca4a67e8f92637c7e4e706e45716544786649807455898867949e7fa2af94aeb9a4b6bdb0bcbcb6c0babbc4bac1cabcc6d0bdc8d2bcc8d3bcc8d4bcc7d4bfc8d4c4cbd6cbcfd8ced0d8caced6c6ccd6c2c9d4c3c7d2c6c5cfc7c0cbc5bac5c3b4c2c5b3c1c8b3c1ccb2c1d0a7bcd697b5da8bb1db7fadd777a9d372a8ce6da7c765a5',
  'daa3b4dbb3badabbbad0aeaebf9096a96a789349617e34526a2c54652e5c6a3364793f6e8e507ba1668aaf7d9ab88fa5bd9cadbea5b2bfaeb8bfb6bcbebcc2bec1c7bec3c9bcc3cabcc3ccbbc1cdbbc0cdc1c2cfc5c4cfc4c3cebfbeccbbb8c7b7b1c2b4a8bab29db1b193a9b38ea5ba8fa6c493a9cd97add494afd78caed984acd97caad575a8d06fa7cb69a6c563a5',
  'd99db1daafb8dababad4b1afc89697b46e75a049588f3448822c467f2c4b853152933958a24663ae5872b66c85bd8096bf8ea2bf98aac0a0aec0a6b1c1aeb4c4b7b8c6bcbac5bdbcc1bbbebab5bfb1acbcaba6bca7a2b9a39db79e96b4988dac8f81a386749980668e835e878f5e869e648ab16e92c4799bd180a2d780a7d87da8d677a8d472a8cd6aa5c764a5c15ea2',
  'd897b0d9aab6dab9b9d8b8b3d1a49fc7847fb95e60af464caa3943a83643aa3845af3a47b6404dbb4f5bbf606dc27081c28295c08ea3bf96a9bf9bacc2a2b0c7a9b0ccb0afcdb3afc8b1afbda9afaa98aa9889a5867a9f796f99716593685a8c5f4e8358427a54387258356f693b737e457a995384b46490c9719cd478a2d577a4d473a6d16ea7ca67a5c260a4bd5ba2',
  'd792add9a5b5dbb7badbbdb8d9b2a8d6988cd0786ecb5d56c84946c5403fc33b3dc23739c43a3cc44345c45054c56068c5737fc48394c18ea2be95a9bf9aacc39fadc8a5accea9abcda9a8c3a2a5b0929f998097826d8f705b87634d7e5a41785237704e306a492c664c2c6858326f6d3d788a4c83aa5d8ec56b99d173a1d373a4d06ea4cb68a5c662a5bf5ba4bb58a3',
  'd48daad89eb3dbb4b9ddbfbadebbb2dca89cda8b7ed66e61d2554dce4742cc3e3bc93634c73331c53735c7403ec74d4ec76063c7747dc48391c18d9ebc93a4be98a9c19cabc8a1accba4a9c9a2a6c19aa2b18c9a9f7d928f6e8984617f7d5777784f70754c6d6f476c6b46706e47797d4d8295578cb16494c76f9bd172a0d16fa4cc68a4c662a4c05ea3bc59a2b856a1',
  'd48daad89ab1daafb9ddbdbbdebfb7deb4a8dc9c8dda7f71d56459d3534ad0463fcc3b36ca3532c8322fc73431c73d3ac84c4ac96162c77478c6848bc48e98c194a0bf97a5c29baac69fabcaa1aacba2a9c69ca5c196a0ba9099b68890b58488b28082af7b7eaa757ea36f82a06989a4668eb16893c36f9ace729ed070a1cc69a2c663a3c15da2bc58a2b755a1b453a0',
  'd48aa8d795aedba9b5dcb8badec1b9dfbeb2dfb09fdd9884db7f6bd86a58d35a4bd34e43d0453dcd3b35ca3632c93834ca423ecb534fca6361cb7675cb8685c88d90c39298c1969fc19aa5c69eaac8a1accba1accca1abcea2a9d1a3a5d3a49fd3a198d19a93ce9193c88392c57793c57195ca6f97d0709bd26f9fcd6ba0c664a2c15da2bb57a1b554a0b0509ead509f',
  'd589a8d891acdba1b1deb5b6e0c1b9e1c3b7e1bdace1af98e09d80dd8a6cda7a5dd86e54d6624dd45445d04c42d0473fce4740ce4e48cf5953cf6962cf7871ce847ecc8d88c89390c59698c49aa1c49da7c69eabc9a1aecca3aed2a7afd7aaacd9a5a6d89aa1d68d9dd37d98d27396d16f95d26e96d26d9ace6a9ec764a0c15ea1bb58a1b4529faf509fab4e9da84b9c',
  'cb84a3d28ba6d89aabddadb0debab3e0c2b5e1c4b2e1bda5e2b293e1a480de9770dc8b66da805fd97557d66a53d35f4fd2594cd1594ed15d53d2645ad26e63d2796dd28376d08c80cc9389c89692c5999bc49ba4c59ca9c79daccd9badd198aad290a5d3849ed37999d27095d26c94d16a93cf6996cd6799c7629bbe5a9cb8559cb4529dae4d9ca94a9ba5499ba4489a',
];

/** Generador pseudoaleatorio con semilla (mulberry32). */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n) => Math.min(1, Math.max(0, n));
const smoothstep = (a, b, n) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// Conversión entre sRGB y OKLab: ahí la claridad y el color se mueven por separado.
const toLinear = (channel) => {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toGamma = (v) => 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function toOklab([r, g, b]) {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/**
 * El mismo cielo, de noche. Todo baja de claridad, pero lo que tiene color
 * baja menos: el coral, el rosa y el celeste quedan como brillos. La bruma,
 * que casi no tiene color, se tiñe de azul profundo en vez de quedar gris.
 * Todo es continuo (sin umbrales), para que las manchas no ganen borde.
 */
function toNight(color) {
  const [L, a, b] = toOklab(color);
  const chroma = Math.hypot(a, b);
  const hazy = 1 - clamp(chroma / 0.12);
  return fromOklab([
    L * Math.min(0.8, 0.4 + 1.9 * chroma),
    a * 1.12 + 0.004 * hazy,
    b * 1.12 - 0.055 * hazy,
  ]);
}

const THEMES = { light: (color) => color, dark: toNight };

// El campo reducido, ampliado y suavizado: de aquí salen los dos temas.
const fieldPixels = Buffer.from(FIELD.join(''), 'hex');
const { data: base } = await sharp(fieldPixels, {
  raw: { width: FIELD_WIDTH, height: FIELD.length, channels: 3 },
})
  .resize(WIDTH, HEIGHT, { fit: 'fill', kernel: 'cubic' })
  .blur(10)
  .raw()
  .toBuffer({ resolveWithObject: true });

mkdirSync(OUT_DIR, { recursive: true });
const size = WIDTH * HEIGHT;

for (const [theme, tone] of Object.entries(THEMES)) {
  // Un punto de ruido rompe las franjas que deja la compresión en un degradado tan suave.
  const next = random(SEED + 1);
  const pixels = Buffer.alloc(size * 3);
  for (let i = 0; i < size; i++) {
    const o = i * 3;
    const color = tone([base[o], base[o + 1], base[o + 2]]);
    const dither = (next() - 0.5) * 3;
    pixels[o] = Math.round(clamp((color[0] + dither) / 255) * 255);
    pixels[o + 1] = Math.round(clamp((color[1] + dither) / 255) * 255);
    pixels[o + 2] = Math.round(clamp((color[2] + dither) / 255) * 255);
  }
  const out = join(OUT_DIR, `olibia-${theme}.webp`);
  const info = await sharp(pixels, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
    .webp({ quality: 82, effort: 6, smartSubsample: true })
    .toFile(out);
  console.log(`fondo: ${out.replace(ROOT + '/', '')} · ${WIDTH}×${HEIGHT} · ${(info.size / 1024).toFixed(1)} KB`);
}

// El grano: ruido suavizado apenas, para que tenga cuerpo, sobre una baldosa
// que se repite sin costura (se suaviza con sus bordes ya repetidos). Los
// puntos claros van en blanco y los oscuros en negro, con la transparencia
// según qué tan lejos están del medio: así sirve sobre cualquier color.
const MARGIN = 16;
const nextGrain = random(SEED + 2);
const noise = Buffer.alloc(GRAIN_SIZE * GRAIN_SIZE);
for (let i = 0; i < noise.length; i++) noise[i] = Math.round(nextGrain() * 255);
// En dos pasos: sharp recorta antes de ampliar aunque se pidan al revés.
const padded = await sharp(noise, { raw: { width: GRAIN_SIZE, height: GRAIN_SIZE, channels: 1 } })
  .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, extendWith: 'repeat' })
  .blur(0.8)
  .raw()
  .toBuffer({ resolveWithObject: true });
const { data: softPixels, info: softInfo } = await sharp(padded.data, {
  raw: { width: padded.info.width, height: padded.info.height, channels: padded.info.channels },
})
  .extract({ left: MARGIN, top: MARGIN, width: GRAIN_SIZE, height: GRAIN_SIZE })
  .raw()
  .toBuffer({ resolveWithObject: true });
// Un valor por punto, venga con los canales que venga.
const soft = new Uint8Array(GRAIN_SIZE * GRAIN_SIZE);
for (let i = 0; i < soft.length; i++) soft[i] = softPixels[i * softInfo.channels];

let mean = 0;
for (let i = 0; i < soft.length; i++) mean += soft[i];
mean /= soft.length;
let deviation = 0;
for (let i = 0; i < soft.length; i++) deviation += (soft[i] - mean) ** 2;
deviation = Math.sqrt(deviation / soft.length);

const GRAIN_STRENGTH = 0.05;
const grain = Buffer.alloc(GRAIN_SIZE * GRAIN_SIZE * 4);
for (let i = 0; i < soft.length; i++) {
  // En desviaciones típicas, con tope: unos pocos puntos extremos no mandan.
  const value = Math.max(-2, Math.min(2, (soft[i] - mean) / deviation));
  const tone = value > 0 ? 255 : 0;
  const o = i * 4;
  grain[o] = tone;
  grain[o + 1] = tone;
  grain[o + 2] = tone;
  grain[o + 3] = Math.round(Math.abs(value) * GRAIN_STRENGTH * 255);
}
const grainOut = join(OUT_DIR, 'grain.png');
const grainInfo = await sharp(grain, { raw: { width: GRAIN_SIZE, height: GRAIN_SIZE, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile(grainOut);
console.log(`grano: ${grainOut.replace(ROOT + '/', '')} · ${GRAIN_SIZE}×${GRAIN_SIZE} · ${(grainInfo.size / 1024).toFixed(1)} KB`);
