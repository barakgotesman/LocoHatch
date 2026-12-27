import { POSTCARD_FRAMES, POSTCARD_SIZE, stampFor, stopName } from '@loco/shared';
import type { PostcardFrameDef, PostcardFrameId, StampData } from '@loco/shared';
import { STAR_PATH } from '../../components/Icon';

/**
 * The 2D half of the postcard: frame, title, stars and stamp, drawn over the 3D picture on a
 * plain canvas. Pure drawing from data; nothing here decides anything.
 */

const NAVY = '#1D2B4F';
const CREAM = '#F6F1E6';
const GOLD = '#F4B23E';
const CORAL = '#F26B3A';
const TURQUOISE = '#2BB7C4';
/** Display font of the game; the canvas falls back to the same stack as the page. */
const FONT = "'Big Shoulders Display', 'Oswald', 'Roboto Condensed', 'Arial Narrow', sans-serif";
/** The star path is drawn in a 32 x 32 box. */
const STAR_BOX = 32;

/**
 * Make sure the display font is loaded before text is measured, or the card would use a fallback.
 * @returns resolves when ready (or immediately when fonts cannot be queried)
 */
export async function ensureFont(): Promise<void> {
  try {
    await document.fonts.load(`900 100px ${FONT}`);
  } catch {
    // The fallback stack still gives a readable card.
  }
}

/**
 * Draw one star.
 * @param ctx - canvas context
 * @param cx - centre x
 * @param cy - centre y
 * @param size - side of the 32-unit box in px
 * @param filled - earned (gold) or empty (outline), so it never relies on colour alone
 */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, filled: boolean): void {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / STAR_BOX, size / STAR_BOX);
  const p = new Path2D(STAR_PATH);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.4;
  if (filled) {
    ctx.fillStyle = GOLD;
    ctx.strokeStyle = NAVY;
    ctx.fill(p);
    ctx.stroke(p);
  } else {
    ctx.fillStyle = 'rgba(29,43,79,0.55)';
    ctx.strokeStyle = CREAM;
    ctx.fill(p);
    ctx.stroke(p);
  }
  ctx.restore();
}

/**
 * Outlined display text, like the game's titles.
 * @param ctx - canvas context
 * @param text - the string
 * @param x - centre x
 * @param y - baseline y
 * @param px - font size
 * @param fill - fill colour
 */
function title(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, fill: string): void {
  ctx.font = `900 ${px}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.16;
  ctx.strokeStyle = NAVY;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/**
 * The paper border. The perforated frame punches holes through the paper (the corners of the PNG
 * stay transparent), the ticket frame is a plain band, the sunburst frame adds rays on the sky.
 * @param ctx - canvas context
 * @param f - frame data
 */
function frame(ctx: CanvasRenderingContext2D, f: PostcardFrameDef): void {
  const { width: w, height: h } = POSTCARD_SIZE;
  const b = f.border;
  if (f.edge === 'rays') {
    // Soft rays fanning from behind the truck, drawn first so the border sits on top.
    ctx.save();
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#FFF1C8';
    for (let i = 0; i < 12; i++) {
      const a0 = Math.PI + (i * Math.PI) / 12;
      const a1 = a0 + Math.PI / 24;
      ctx.beginPath();
      ctx.moveTo(w / 2, h * 0.62);
      ctx.arc(w / 2, h * 0.62, h, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = f.paper;
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(b, b, w - 2 * b, h - 2 * b);
  ctx.fill('evenodd');
  ctx.strokeStyle = f.line;
  ctx.lineWidth = 5;
  ctx.strokeRect(b, b, w - 2 * b, h - 2 * b);
  if (f.edge === 'perforated') {
    ctx.globalCompositeOperation = 'destination-out';
    const r = 13;
    const step = 44;
    for (let x = step / 2; x < w; x += step) {
      for (const y of [0, h]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let y = step / 2; y < h; y += step) {
      for (const x of [0, w]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Small studs along the band, so the ticket and sunburst frames read as made, not just a line.
    ctx.fillStyle = f.line;
    for (let x = 60; x < w - 30; x += 60) {
      ctx.beginPath();
      ctx.arc(x, b / 2, 5, 0, Math.PI * 2);
      ctx.arc(x, h - b / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * The wordless badge: an outline whose points grow with the stars, and a small emblem of the stop.
 * @param ctx - canvas context
 * @param cx - centre x
 * @param cy - centre y
 * @param r - radius
 * @param s - stamp data
 */
function stamp(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, s: StampData): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.2);
  const points = { plain: 0, round: 0, scallop: 14, burst: 18 }[s.shape];
  ctx.beginPath();
  if (points === 0) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  } else {
    const inner = s.shape === 'burst' ? 0.82 : 0.93;
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points;
      const rr = i % 2 === 0 ? r : r * inner;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  ctx.fillStyle = s.shape === 'burst' ? GOLD : CREAM;
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.fill();
  ctx.stroke();
  // Inner ring.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 10]);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.setLineDash([]);
  // Emblem, in navy and coral.
  ctx.fillStyle = CORAL;
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 6;
  const u = r * 0.4;
  if (s.emblem === 'sun') {
    ctx.beginPath();
    ctx.arc(0, 0, u * 0.55, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * u * 0.8, Math.sin(a) * u * 0.8);
      ctx.lineTo(Math.cos(a) * u * 1.15, Math.sin(a) * u * 1.15);
      ctx.stroke();
    }
  } else if (s.emblem === 'wave') {
    ctx.strokeStyle = TURQUOISE;
    for (const dy of [-u * 0.45, u * 0.2]) {
      ctx.beginPath();
      ctx.moveTo(-u, dy);
      ctx.bezierCurveTo(-u * 0.5, dy - u * 0.5, -u * 0.2, dy + u * 0.5, 0, dy);
      ctx.bezierCurveTo(u * 0.3, dy - u * 0.5, u * 0.6, dy + u * 0.5, u, dy);
      ctx.stroke();
    }
  } else if (s.emblem === 'tower') {
    ctx.fillStyle = NAVY;
    ctx.fillRect(-u * 0.9, -u * 0.1, u * 0.7, u * 1.1);
    ctx.fillRect(-u * 0.1, -u * 0.9, u * 0.8, u * 1.9);
    ctx.fillStyle = GOLD;
    for (const [x, y] of [[0.05, -0.6], [0.4, -0.6], [0.05, -0.2], [0.4, -0.2], [0.05, 0.2], [0.4, 0.2]] as const) ctx.fillRect(u * x, u * y, u * 0.2, u * 0.2);
  } else {
    // Crescent moon: a navy disc with a badge-coloured disc over it (never erasing the picture below).
    ctx.beginPath();
    ctx.arc(0, 0, u, 0, Math.PI * 2);
    ctx.fillStyle = NAVY;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(u * 0.45, -u * 0.25, u * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = s.shape === 'burst' ? GOLD : CREAM;
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Paint the whole overlay over the 3D picture already on the canvas.
 * @param ctx - canvas context (POSTCARD_SIZE)
 * @param frameId - which frame
 * @param levelId - the stop
 * @param stars - stars earned (0-3)
 */
export function paintPostcard(ctx: CanvasRenderingContext2D, frameId: PostcardFrameId, levelId: string, stars: number): void {
  const { width: w, height: h } = POSTCARD_SIZE;
  const f = POSTCARD_FRAMES[frameId];
  frame(ctx, f);

  const b = f.border;
  // Title: the game name big, the stop under it.
  title(ctx, 'LOCO HATCH', w / 2, b + 130, 128, CREAM);
  title(ctx, stopName(levelId).toUpperCase(), w / 2, b + 214, 78, GOLD);

  // Stars on a ribbon, bottom left of centre so the stamp has the right corner.
  const ribbonY = h - b - 118;
  ctx.save();
  ctx.fillStyle = NAVY;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.roundRect(b + 40, ribbonY - 62, 470, 124, 62);
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < 3; i++) star(ctx, b + 40 + 85 + i * 150, ribbonY, 112, i < stars);

  stamp(ctx, w - b - 150, h - b - 190, 118, stampFor(levelId, stars));
}
