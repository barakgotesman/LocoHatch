/* global console */
/**
 * Renders the install icons and the link-preview image (og.png, from og.svg) from the same artwork as the inline favicon in index.html (navy
 * rounded square, coral sun, sea waves, cream wave). Playwright is already a dev dependency of
 * the repo, so no image library is added. Run: node apps/web/scripts/make-icons.mjs
 * Output goes to apps/web/public/ and is committed, so the build never needs a browser.
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/** The artwork on a 64 x 64 grid, without the background square. */
const SUN = '<circle cx="32" cy="28" r="17" fill="#f26b3a"/>';
const WAVES = `<path d="M0 40q8-6 16 0t16 0t16 0t16 0v24H0Z" fill="#2bb7c4"/>
<path d="M0 51q8-6 16 0t16 0t16 0t16 0v13H0Z" fill="#f6f1e6"/>`;

/**
 * @param {{ rx: number, scale: number }} o - corner radius of the background (0 = full bleed) and
 *   how much the sun is scaled about the centre (maskable icons keep it inside the safe zone; the
 *   waves always run edge to edge so no navy strip shows below them)
 * @returns {string} svg markup
 */
function svg({ rx, scale }) {
  const t = `translate(32 32) scale(${scale}) translate(-32 -32)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
<defs><clipPath id="c"><rect width="64" height="64" rx="${rx}"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="64" height="64" fill="#1d2b4f"/><g transform="${t}">${SUN}</g>${WAVES}</g></svg>`;
}

const JOBS = [
  { file: 'icon-192.png', size: 192, rx: 14, scale: 1, transparent: true },
  { file: 'icon-512.png', size: 512, rx: 14, scale: 1, transparent: true },
  // Maskable: full-bleed navy (the OS applies its own mask) and art inside the central 80% circle.
  { file: 'icon-maskable-512.png', size: 512, rx: 0, scale: 0.72, transparent: false },
  // iOS draws its own rounded corners over an opaque square.
  { file: 'apple-touch-icon.png', size: 180, rx: 0, scale: 0.9, transparent: false },
];

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const job of JOBS) {
  await page.setViewportSize({ width: job.size, height: job.size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${job.size}px;height:${job.size}px}</style>${svg(job)}`,
  );
  const png = await page.screenshot({ omitBackground: job.transparent, type: 'png' });
  await writeFile(join(OUT, job.file), png);
  console.log('wrote', job.file);
}
// Link-preview card: public/og.svg is the source, rasterised because most crawlers reject SVG.
await page.setViewportSize({ width: 1200, height: 630 });
const og = await readFile(join(OUT, 'og.svg'), 'utf8');
await page.setContent(`<style>html,body{margin:0}svg{display:block}</style>${og}`);
await writeFile(join(OUT, 'og.png'), await page.screenshot({ type: 'png' }));
console.log('wrote og.png');
await browser.close();
