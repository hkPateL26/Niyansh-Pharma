// Shared Niyansh Pharma diagonal tiled watermark utility (Canvas + SVG Data URI)

const NP_MARK_DATA_URI = 'data:image/png;base64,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';

let cachedNpImg = null;
let npImgPromise = null;

export function ensureWatermarkLogo() {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (cachedNpImg && cachedNpImg.complete && cachedNpImg.naturalWidth > 0) {
    return Promise.resolve(cachedNpImg);
  }
  if (npImgPromise) return npImgPromise;
  npImgPromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      cachedNpImg = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = NP_MARK_DATA_URI;
  });
  return npImgPromise;
}

const STAMP_GROUP_SVG = (cx, cy) =>
  `<g transform="translate(${cx}, ${cy}) rotate(-28)">` +
    `<image href="${NP_MARK_DATA_URI}" x="-82" y="-17" width="34" height="34" preserveAspectRatio="xMidYMid meet"/>` +
    `<text x="-43" y="5" font-size="14" font-weight="800" font-family="Arial, Helvetica, sans-serif" letter-spacing="0.5" fill="#0f172a" stroke="#ffffff" stroke-width="2.5" paint-order="stroke">NIYANSH PHARMA</text>` +
  `</g>`;

export const WATERMARK_DATA_URI = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220" viewBox="0 0 340 220">` +
    `<g opacity="0.09">${STAMP_GROUP_SVG(85, 55)}${STAMP_GROUP_SVG(255, 165)}</g>` +
  `</svg>`
)}")`;

export function isOurNiyanshProduct(product) {
  if (!product || typeof product !== 'object') return false;
  return Boolean(
    product.isOurProduct ||
    /niyansh/i.test(String(product.manufacturer || '')) ||
    /niyansh/i.test(String(product.company || ''))
  );
}

export function hasBakedNiyanshWatermark(url) {
  if (!url || typeof url !== 'string') return false;
  return /(?:[?&]npwm=1|#npwm)(?:&|$)/.test(url);
}

export function markUrlAsWatermarked(url) {
  if (!url || typeof url !== 'string') return url;
  if (hasBakedNiyanshWatermark(url)) return url;
  if (url.startsWith('data:')) {
    return `${url}#npwm`;
  }
  return `${url}${url.includes('?') ? '&' : '?'}npwm=1`;
}

/**
 * Draws a staggered diagonal tiled "NIYANSH PHARMA" (real NP logo + text) watermark
 * directly onto a 2D Canvas context (used both at upload time and for live photo baking).
 */
export async function applyNiyanshWatermark(ctx, width, height) {
  if (!ctx || !width || !height) return;

  const npImg = await ensureWatermarkLogo();
  const refDim = Math.max(width, height, 400);
  const scale = Math.max(0.35, Math.min(1, refDim / 1200));
  const iconSize = Math.round(52 * scale);
  const fontSize = Math.round(25 * scale);
  const gap = Math.round(10 * scale);
  const labelText = 'NIYANSH PHARMA';

  const stampCanvas = document.createElement('canvas');
  const measureCtx = stampCanvas.getContext('2d');
  if (!measureCtx) return;

  const fontSpec = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`;
  measureCtx.font = fontSpec;
  const textWidth = Math.ceil(measureCtx.measureText(labelText).width);
  const pad = Math.round(8 * scale);
  const stampW = pad * 2 + iconSize + gap + textWidth;
  const stampH = Math.max(iconSize, fontSize) + pad * 2;
  stampCanvas.width = stampW;
  stampCanvas.height = stampH;

  const sCtx = stampCanvas.getContext('2d');
  if (!sCtx) return;

  sCtx.globalAlpha = 0.09;

  // Draw real NP monogram on left
  if (npImg) {
    const iconY = (stampH - iconSize) / 2;
    sCtx.drawImage(npImg, pad, iconY, iconSize, iconSize);
  }

  // Draw "NIYANSH PHARMA" label next to emblem
  const textX = pad + iconSize + gap;
  const textY = stampH / 2;
  sCtx.font = fontSpec;
  sCtx.textBaseline = 'middle';
  sCtx.textAlign = 'left';
  sCtx.lineWidth = Math.max(1.5, 2.5 * scale);
  sCtx.strokeStyle = '#ffffff';
  sCtx.strokeText(labelText, textX, textY);
  sCtx.fillStyle = '#0f172a';
  sCtx.fillText(labelText, textX, textY);

  // Tile across rotated grid
  const stepX = stampW + Math.round(75 * scale);
  const stepY = stampH + Math.round(95 * scale);
  const diag = Math.ceil(Math.hypot(width, height));

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-28 * Math.PI) / 180);

  let rowIdx = 0;
  for (let y = -diag * 0.75; y <= diag * 0.75; y += stepY) {
    const rowOffset = (rowIdx % 2) * (stepX / 2);
    for (let x = -diag * 0.75 - stepX; x <= diag * 0.75 + stepX; x += stepX) {
      ctx.drawImage(stampCanvas, x + rowOffset - stampW / 2, y - stampH / 2);
    }
    rowIdx += 1;
  }
  ctx.restore();
}
