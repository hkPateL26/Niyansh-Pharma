import React, { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { translateServerMessage } from '../utils/i18nErrors';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Upload,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Sparkles,
  Package,
  Search,
  X,
  RefreshCw,
  Tag,
  Maximize2,
  KeyRound
} from 'lucide-react';
import { broadcastLiveEvent, SYNC_EVENTS } from '../utils/liveSync';
import { setCachedBanners } from '../utils/settingsCache';

const DEFAULT_SLIDES = [
  {
    id: 'default-slide-1',
    image: '/banners/hero-banner-2-wide.jpg',
    badge: 'WHO-GMP CERTIFIED SUPPLY',
    title: 'Genuine Formulations & Critical Care',
    subtitle: 'Direct wholesale distribution across Rajkot & Gujarat with verified batch compliance.',
    ctaText: 'Browse Catalog',
    ctaLink: '/products',
    fitMode: 'cover',
    enabled: true
  },
  {
    id: 'default-slide-2',
    image: '/banners/hero-banner-3-wide.jpg',
    badge: 'HIGH-MARGIN B2B SCHEMES',
    title: '10+1 & 15+2 Chemist Bonus Deals',
    subtitle: 'Order fast at direct PTR rates with same-day cold-chain dispatch.',
    ctaText: 'Open Quick Order',
    ctaLink: '/quick-order',
    fitMode: 'cover',
    enabled: true
  }
];

const HERO_BOX_WIDTH = 1280;
const HERO_BOX_HEIGHT = 720;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (ev) => resolve(ev.target.result);
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onerror = () => reject(new Error('Could not load image for 16:9 composition'));
    img.onload = () => resolve(img);
    img.src = src;
  });
}

function sampleEdgeRgb(pixels, width, height, xStart, xEnd, yStart, yEnd) {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const idx = (y * width + x) * 4;
      r += pixels[idx];
      g += pixels[idx + 1];
      b += pixels[idx + 2];
      count += 1;
    }
  }
  if (!count) return [12, 61, 108];
  return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
}

/**
 * Softly feathers the outer edges of an offscreen image buffer so it melts seamlessly
 * into the extended 16:9 studio canvas without leaving hard cut lines, while keeping 92%+
 * of the inner content razor-sharp and untouched.
 */
function buildFeatheredCenterBuffer(img, drawW, drawH, featherX, featherY) {
  const buf = document.createElement('canvas');
  buf.width = drawW;
  buf.height = drawH;
  const bCtx = buf.getContext('2d');
  bCtx.imageSmoothingEnabled = true;
  bCtx.imageSmoothingQuality = 'high';
  bCtx.drawImage(img, 0, 0, drawW, drawH);

  bCtx.globalCompositeOperation = 'destination-out';
  if (featherX > 4) {
    const gradL = bCtx.createLinearGradient(0, 0, featherX, 0);
    gradL.addColorStop(0, 'rgba(0,0,0,1)');
    gradL.addColorStop(0.35, 'rgba(0,0,0,0.45)');
    gradL.addColorStop(1, 'rgba(0,0,0,0)');
    bCtx.fillStyle = gradL;
    bCtx.fillRect(0, 0, featherX, drawH);

    const gradR = bCtx.createLinearGradient(drawW - featherX, 0, drawW, 0);
    gradR.addColorStop(0, 'rgba(0,0,0,0)');
    gradR.addColorStop(0.65, 'rgba(0,0,0,0.45)');
    gradR.addColorStop(1, 'rgba(0,0,0,1)');
    bCtx.fillStyle = gradR;
    bCtx.fillRect(drawW - featherX, 0, featherX, drawH);
  }
  if (featherY > 4) {
    const gradT = bCtx.createLinearGradient(0, 0, 0, featherY);
    gradT.addColorStop(0, 'rgba(0,0,0,1)');
    gradT.addColorStop(0.35, 'rgba(0,0,0,0.45)');
    gradT.addColorStop(1, 'rgba(0,0,0,0)');
    bCtx.fillStyle = gradT;
    bCtx.fillRect(0, 0, drawW, featherY);

    const gradB = bCtx.createLinearGradient(0, drawH - featherY, 0, drawH);
    gradB.addColorStop(0, 'rgba(0,0,0,0)');
    gradB.addColorStop(0.65, 'rgba(0,0,0,0.45)');
    gradB.addColorStop(1, 'rgba(0,0,0,1)');
    bCtx.fillStyle = gradB;
    bCtx.fillRect(0, drawH - featherY, drawW, featherY);
  }
  bCtx.globalCompositeOperation = 'source-over';
  return buf;
}

/**
 * Detects whether a wide image has blurred or uniform pillarbox sidebars baked into left/right edges
 * (for example from older auto-fit uploads) and trims them off so AI Outpaint receives the crisp inner poster.
 */
function detectAndTrimBakedSidebars(img) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH || srcW / Math.max(1, srcH) < 1.35) {
    return { trimmed: false, srcOrCanvas: img };
  }

  const probeW = 160;
  const probeH = 90;
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeW;
  probeCanvas.height = probeH;
  const pCtx = probeCanvas.getContext('2d');
  pCtx.drawImage(img, 0, 0, probeW, probeH);
  const px = pCtx.getImageData(0, 0, probeW, probeH).data;

  // Measure high-frequency vertical edge detail per column in middle 70% height
  const colDetail = new Float32Array(probeW);
  const yStart = Math.floor(probeH * 0.15);
  const yEnd = Math.floor(probeH * 0.85);
  for (let x = 1; x < probeW - 1; x++) {
    let diffSum = 0;
    for (let y = yStart; y < yEnd; y++) {
      const idx = (y * probeW + x) * 4;
      const idxPrev = (y * probeW + (x - 1)) * 4;
      const idxUp = ((y - 1) * probeW + x) * 4;
      diffSum +=
        Math.abs(px[idx] - px[idxPrev]) +
        Math.abs(px[idx + 1] - px[idxPrev + 1]) +
        Math.abs(px[idx + 2] - px[idxPrev + 2]) +
        Math.abs(px[idx] - px[idxUp]) +
        Math.abs(px[idx + 1] - px[idxUp + 1]) +
        Math.abs(px[idx + 2] - px[idxUp + 2]);
    }
    colDetail[x] = diffSum / Math.max(1, yEnd - yStart);
  }

  let centerDetail = 0;
  const cStart = Math.floor(probeW * 0.35);
  const cEnd = Math.floor(probeW * 0.65);
  for (let x = cStart; x < cEnd; x++) centerDetail += colDetail[x];
  centerDetail /= Math.max(1, cEnd - cStart);

  // If center has crisp detail while outer bands are significantly softer/blurred, find inner bounds
  const lowThresh = Math.max(12, centerDetail * 0.38);
  let leftEdge = 0;
  while (leftEdge < Math.floor(probeW * 0.28) && colDetail[leftEdge] < lowThresh) {
    leftEdge += 1;
  }
  let rightEdge = probeW - 1;
  while (rightEdge > Math.floor(probeW * 0.72) && colDetail[rightEdge] < lowThresh) {
    rightEdge -= 1;
  }

  const leftFrac = leftEdge / probeW;
  const rightFrac = (probeW - 1 - rightEdge) / probeW;
  const isSymmetricSidebar =
    leftFrac >= 0.06 &&
    rightFrac >= 0.06 &&
    Math.abs(leftFrac - rightFrac) <= 0.06 &&
    (rightEdge - leftEdge) / probeW >= 0.45;

  if (!isSymmetricSidebar) {
    return { trimmed: false, srcOrCanvas: img };
  }

  const cropX = Math.round(leftFrac * srcW) + 2;
  const cropW = Math.max(100, srcW - cropX - Math.round(rightFrac * srcW) - 2);
  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = srcH;
  const oCtx = out.getContext('2d');
  oCtx.drawImage(img, cropX, 0, cropW, srcH, 0, 0, cropW, srcH);
  return { trimmed: true, srcOrCanvas: out, dataUrl: out.toDataURL('image/jpeg', 0.92) };
}

/**
 * Normalizes any image (uploaded or AI-generated) to exact 1280x720 (16:9) Home Hero Box size.
 * Preserves 100% of inner content cleanly with bright seamless studio edge extension (no dark sidebars).
 */
async function generateHeroBoxImageDataUrl(sourceOrFile, { maxBytes = 290000 } = {}) {
  const src = sourceOrFile instanceof File ? await readFileAsDataUrl(sourceOrFile) : String(sourceOrFile || '');
  const loadedImg = await loadHtmlImage(src);
  const { trimmed, srcOrCanvas } = detectAndTrimBakedSidebars(loadedImg);

  const canvas = document.createElement('canvas');
  canvas.width = HERO_BOX_WIDTH;
  canvas.height = HERO_BOX_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const srcW = srcOrCanvas.naturalWidth || srcOrCanvas.width;
  const srcH = srcOrCanvas.naturalHeight || srcOrCanvas.height;
  const srcRatio = srcW / Math.max(1, srcH);

  if (!trimmed && srcRatio >= 1.66 && srcRatio <= 1.90) {
    // Already 16:9 widescreen — scale cleanly edge-to-edge without cropping or distorting content
    const scale = Math.max(HERO_BOX_WIDTH / srcW, HERO_BOX_HEIGHT / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const dx = Math.round((HERO_BOX_WIDTH - drawW) / 2);
    const dy = Math.round((HERO_BOX_HEIGHT - drawH) / 2);
    ctx.fillStyle = '#081b33';
    ctx.fillRect(0, 0, HERO_BOX_WIDTH, HERO_BOX_HEIGHT);
    ctx.drawImage(srcOrCanvas, dx, dy, drawW, drawH);
  } else {
    // Sample edge patches (top, mid, bottom on left & right) for multi-directional studio backdrop continuation
    const probeSize = 48;
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = probeSize;
    probeCanvas.height = probeSize;
    const pCtx = probeCanvas.getContext('2d');
    pCtx.drawImage(srcOrCanvas, 0, 0, probeSize, probeSize);
    const px = pCtx.getImageData(0, 0, probeSize, probeSize).data;

    const [ltR, ltG, ltB] = sampleEdgeRgb(px, probeSize, probeSize, 1, 5, 1, 12);
    const [lmR, lmG, lmB] = sampleEdgeRgb(px, probeSize, probeSize, 1, 5, 18, 30);
    const [lbR, lbG, lbB] = sampleEdgeRgb(px, probeSize, probeSize, 1, 5, probeSize - 12, probeSize - 1);

    const [rtR, rtG, rtB] = sampleEdgeRgb(px, probeSize, probeSize, probeSize - 5, probeSize - 1, 1, 12);
    const [rmR, rmG, rmB] = sampleEdgeRgb(px, probeSize, probeSize, probeSize - 5, probeSize - 1, 18, 30);
    const [rbR, rbG, rbB] = sampleEdgeRgb(px, probeSize, probeSize, probeSize - 5, probeSize - 1, probeSize - 12, probeSize - 1);

    const leftGrad = ctx.createLinearGradient(0, 0, 0, HERO_BOX_HEIGHT);
    leftGrad.addColorStop(0, `rgb(${ltR}, ${ltG}, ${ltB})`);
    leftGrad.addColorStop(0.5, `rgb(${lmR}, ${lmG}, ${lmB})`);
    leftGrad.addColorStop(1, `rgb(${lbR}, ${lbG}, ${lbB})`);
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, HERO_BOX_WIDTH / 2 + 40, HERO_BOX_HEIGHT);

    const rightGrad = ctx.createLinearGradient(0, 0, 0, HERO_BOX_HEIGHT);
    rightGrad.addColorStop(0, `rgb(${rtR}, ${rtG}, ${rtB})`);
    rightGrad.addColorStop(0.5, `rgb(${rmR}, ${rmG}, ${rmB})`);
    rightGrad.addColorStop(1, `rgb(${rbR}, ${rbG}, ${rbB})`);
    ctx.fillStyle = rightGrad;
    ctx.fillRect(HERO_BOX_WIDTH / 2 - 40, 0, HERO_BOX_WIDTH / 2 + 40, HERO_BOX_HEIGHT);

    // Draw centered uncropped original content with gentle edge feathering so zero dark blur bars or hard seams appear
    const fitScale = Math.min(HERO_BOX_WIDTH / srcW, HERO_BOX_HEIGHT / srcH);
    const drawW = Math.round(srcW * fitScale);
    const drawH = Math.round(srcH * fitScale);
    const drawX = Math.round((HERO_BOX_WIDTH - drawW) / 2);
    const drawY = Math.round((HERO_BOX_HEIGHT - drawH) / 2);

    const featherX = drawX > 12 ? Math.min(44, Math.round(drawW * 0.045)) : 0;
    const featherY = drawY > 12 ? Math.min(34, Math.round(drawH * 0.045)) : 0;
    const feathered = buildFeatheredCenterBuffer(srcOrCanvas, drawW, drawH, featherX, featherY);
    ctx.drawImage(feathered, drawX, drawY, drawW, drawH);
  }

  let quality = 0.88;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxBytes && quality > 0.54) {
    quality = Number((quality - 0.08).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

/**
 * Smart 16:9 Hero Box Generator:
 * 1) Automatically trims baked pillarbox sidebars from previously saved slides if present.
 * 2) When non-16:9, sidebarred, or `forceRegenerate` is true: runs Gemini AI Outpainting on backend
 *    so inner content stays 100% preserved while generating natural seamless 16:9 composition.
 * 3) Falls back cleanly to edge-matched Studio Gradient Feathering if AI Key isn't configured or fails.
 */
async function generateHeroBoxImageSmart(
  sourceOrFile,
  { authToken = '', maxBytes = 290000, forceRegenerate = false } = {}
) {
  const src = sourceOrFile instanceof File ? await readFileAsDataUrl(sourceOrFile) : String(sourceOrFile || '');
  const img = await loadHtmlImage(src);
  const { trimmed, srcOrCanvas, dataUrl: trimmedDataUrl } = detectAndTrimBakedSidebars(img);
  const cleanSrc = trimmed && trimmedDataUrl ? trimmedDataUrl : src;
  const srcW = srcOrCanvas.naturalWidth || srcOrCanvas.width;
  const srcH = srcOrCanvas.naturalHeight || srcOrCanvas.height;
  const srcRatio = srcW / Math.max(1, srcH);

  // Only skip AI if already clean 16:9 widescreen AND user did not explicitly request regeneration
  if (!forceRegenerate && !trimmed && srcRatio >= 1.66 && srcRatio <= 1.90) {
    const dataUrl = await generateHeroBoxImageDataUrl(src, { maxBytes });
    return { dataUrl, method: 'exact-16-9', modelUsed: null, aiError: null };
  }

  let aiError = null;

  // Try AI Outpainting on backend so existing/uploaded photos get genuine full-box 16:9 scene continuation
  if (authToken) {
    try {
      let compressedPayload = null;
      if (trimmed && trimmedDataUrl) {
        compressedPayload = trimmedDataUrl;
      } else if (sourceOrFile instanceof File) {
        compressedPayload = await compressImageForAi(sourceOrFile, 1280, 0.86);
      } else if (src.startsWith('data:')) {
        compressedPayload = src;
      } else {
        // Convert same-origin or CORS-allowed URL into compressed base64 so backend doesn't have to fetch it
        const tmpCanvas = document.createElement('canvas');
        const maxDim = 1280;
        let tw = srcW;
        let th = srcH;
        if (tw > maxDim) {
          th = Math.round((th * maxDim) / tw);
          tw = maxDim;
        }
        tmpCanvas.width = tw;
        tmpCanvas.height = th;
        tmpCanvas.getContext('2d').drawImage(srcOrCanvas, 0, 0, tw, th);
        compressedPayload = tmpCanvas.toDataURL('image/jpeg', 0.88);
      }

      const reqBody = compressedPayload
        ? { imageBase64: compressedPayload }
        : { imageUrl: cleanSrc };

      const res = await fetch('/api/ai/outpaint-hero-slide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(reqBody)
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data?.imageBase64) {
        const normalizedUrl = await generateHeroBoxImageDataUrl(data.imageBase64, { maxBytes });
        return {
          dataUrl: normalizedUrl,
          method: 'ai-outpaint',
          modelUsed: data.modelUsed || 'gemini-image',
          aiError: null
        };
      } else if (data?.message) {
        aiError = data.message;
      }
    } catch (err) {
      aiError = err.message;
      console.warn('AI Outpaint fallback notice:', err.message);
    }
  } else {
    aiError = 'Admin session token not present';
  }

  const fallbackUrl = await generateHeroBoxImageDataUrl(cleanSrc, { maxBytes });
  return { dataUrl: fallbackUrl, method: 'studio-canvas', modelUsed: null, aiError };
}

async function compressImageForAi(file, maxDim = 1280, initialQuality = 0.84) {
  const raw = await readFileAsDataUrl(file);
  const img = await loadHtmlImage(raw);
  const canvas = document.createElement('canvas');
  let { width, height } = img;
  if (width > height && width > maxDim) {
    height = Math.round((height * maxDim) / width);
    width = maxDim;
  } else if (height > maxDim) {
    width = Math.round((width * maxDim) / height);
    height = maxDim;
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = initialQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 420000 && quality > 0.45) {
    quality = Number((quality - 0.12).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

export default function AdminHeroSliderManager({ token, showToast }) {
  const { t } = useLanguage();
  const [slides, setSlides] = useState([]);
  const [bannersMeta, setBannersMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [extractingMap, setExtractingMap] = useState({});
  const [isBulkExtracting, setIsBulkExtracting] = useState(false);
  const [productPickerSlideId, setProductPickerSlideId] = useState(null);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);
  const [isSearchingProducts, setIsSearchingProducts] = useState(false);
  const [draftHighlightsMap, setDraftHighlightsMap] = useState({});
  const [fittingMap, setFittingMap] = useState({});
  const [isBulkFitting, setIsBulkFitting] = useState(false);
  const [aiConfig, setAiConfig] = useState({ checked: false, geminiConfigured: true, source: 'unknown', maskedKey: '' });
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);

  const getAuthToken = () => {
    if (token) return token;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('niyansh_admin_token') || '';
    }
    return '';
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch('/api/settings/banners', { cache: 'no-store', headers: { 'x-silent-request': 'true' } })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.success && data.banners) {
          setCachedBanners(data.banners);
          setBannersMeta(data.banners);
          setSlides(
            Array.isArray(data.banners.heroSlides)
              ? data.banners.heroSlides
              : DEFAULT_SLIDES
          );
        } else {
          setSlides(DEFAULT_SLIDES);
        }
      })
      .catch(() => {
        if (active) setSlides(DEFAULT_SLIDES);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const authToken = getAuthToken();
    if (authToken) {
      fetch('/api/ai/config', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${authToken}`, 'x-silent-request': 'true' }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((cfg) => {
          if (active && cfg?.success) {
            setAiConfig({
              checked: true,
              geminiConfigured: Boolean(cfg.geminiConfigured),
              source: cfg.source || 'none',
              maskedKey: cfg.maskedKey || ''
            });
            if (!cfg.geminiConfigured) setShowKeyConfig(true);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, []);

  const notify = (msg, type = 'success') => {
    setStatusMsg({ text: msg, type });
    if (showToast) showToast(msg, type);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleAddSlide = () => {
    const nextIdx = slides.length + 1;
    setSlides((prev) => [
      {
        id: `slide-${Date.now()}`,
        image: '/banners/hero-banner-2.jpg',
        badge: 'NEW PROMO',
        title: `Featured Wholesale Banner ${nextIdx}`,
        subtitle: '',
        productName: '',
        composition: '',
        mrpLabel: '',
        schemeTag: '',
        highlights: [],
        linkedProductId: '',
        linkedProductName: '',
        aiExtracted: false,
        ctaText: 'Explore Products',
        ctaLink: '/products',
        fitMode: 'fit',
        enabled: true
      },
      ...prev
    ]);
    setHasUnsavedChanges(true);
  };

  const compressBannerForExtraction = (src) =>
    new Promise((resolve) => {
      if (!src || (!String(src).startsWith('data:') && !String(src).startsWith('blob:'))) {
        return resolve(src);
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1400;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.86);
          resolve(compressed && compressed.length < String(src).length ? compressed : src);
        } catch (_) {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    });

  const extractSlideFromImage = async (slideId, imageSource, { silentSuccess = false } = {}) => {
    const authToken = getAuthToken();
    if (!authToken) {
      notify(t('admin.heroSlider.tokenMissingAi', 'Admin session token missing. Please sign in again to run AI extraction.'), 'error');
      return false;
    }
    if (!imageSource || !String(imageSource).trim()) {
      notify(t('admin.heroSlider.uploadFirstAi', 'Upload or select an image first before extracting content.'), 'error');
      return false;
    }

    setExtractingMap((prev) => ({ ...prev, [slideId]: true }));
    try {
      const preparedSource = await compressBannerForExtraction(imageSource);
      const isDataUrl = String(preparedSource).startsWith('data:');
      const bodyPayload = isDataUrl ? { imageBase64: preparedSource } : { imageUrl: preparedSource };

      const res = await fetch('/api/ai/extract-hero-slide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(bodyPayload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.extracted) {
        if (data.code === 'MISSING_API_KEY' || data.code === 'INVALID_API_KEY' || res.status === 404) {
          setShowKeyConfig(true);
        }
        if (!silentSuccess) {
          const fallbackErr =
            res.status === 404
              ? t('admin.heroSlider.errEndpoint404', 'Backend AI extraction endpoint not active on current API server (HTTP 404). Make sure GoDaddy MySQL backend is updated.')
              : t('admin.heroSlider.errExtractGeneric', 'Could not auto-extract text from image. You can still type details manually.');
          notify(translateServerMessage(t, data.message, 'admin.heroSlider.errExtractGeneric', fallbackErr), 'error');
        }
        return false;
      }

      const ex = data.extracted;
      setSlides((prev) =>
        prev.map((s) =>
          s.id === slideId
            ? {
                ...s,
                badge: ex.badge || s.badge || '',
                title: ex.title || s.title || '',
                subtitle: ex.subtitle || s.subtitle || '',
                productName: ex.productName || s.productName || '',
                composition: ex.composition || s.composition || '',
                mrpLabel: ex.mrpLabel || s.mrpLabel || '',
                schemeTag: ex.schemeTag || s.schemeTag || '',
                highlights: Array.isArray(ex.highlights) ? ex.highlights : (s.highlights || []),
                ctaText: ex.ctaText || s.ctaText || 'Explore Products',
                ctaLink: ex.ctaLink || s.ctaLink || '/products',
                linkedProductId: ex.linkedProductId || '',
                linkedProductName: ex.linkedProductName || '',
                aiExtracted: true
              }
            : s
        )
      );
      setHasUnsavedChanges(true);

      if (!silentSuccess) {
        notify(
          ex.linkedProductName
            ? t('admin.heroSlider.aiMatchedLinked', 'Auto-extracted poster & linked catalog product "{{name}}"! Review or edit below, then click "Save & Publish Live".', { name: ex.linkedProductName })
            : t('admin.heroSlider.aiExtractedSuccess', 'Auto-extracted poster content & benefits! You can edit or link a product manually below.')
        );
      }
      return true;
    } catch (err) {
      if (!silentSuccess) {
        notify(t('admin.heroSlider.aiExtractError', 'AI extraction error: {{msg}}', { msg: translateServerMessage(t, err.message, 'errors.server.network', err.message) }), 'error');
      }
      return false;
    } finally {
      setExtractingMap((prev) => ({ ...prev, [slideId]: false }));
    }
  };

  const handleBulkAutoFillBlankSlides = async () => {
    const targets = slides.filter(
      (s) => s && s.image && (!String(s.title || '').trim() || !String(s.subtitle || '').trim())
    );
    if (targets.length === 0) {
      notify(t('admin.heroSlider.allSlidesFilled', 'All slides already have headlines and descriptions.'));
      return;
    }
    setIsBulkExtracting(true);
    let updatedCount = 0;
    for (const slide of targets) {
      const ok = await extractSlideFromImage(slide.id, slide.image, { silentSuccess: true });
      if (ok) updatedCount += 1;
    }
    setIsBulkExtracting(false);
    if (updatedCount > 0) {
      notify(t('admin.heroSlider.bulkExtractedCount', 'Auto-extracted content for {{count}} slide(s)! Review & click "Save & Publish Live".', { count: updatedCount }));
    } else {
      notify(t('admin.heroSlider.extractFailedManual', 'Could not extract text automatically. Please verify AI key or edit fields manually.'), 'error');
    }
  };

  useEffect(() => {
    if (!productPickerSlideId) return;
    const q = productQuery.trim();
    const timer = setTimeout(async () => {
      setIsSearchingProducts(true);
      try {
        const url = q
          ? `/api/products?search=${encodeURIComponent(q)}&limit=8&fields=catalog`
          : `/api/products?limit=6&fields=catalog`;
        const res = await fetch(url, { headers: { 'x-silent-request': 'true' } });
        const data = await res.json().catch(() => ({}));
        setProductResults(Array.isArray(data.products) ? data.products : []);
      } catch (_) {
        setProductResults([]);
      } finally {
        setIsSearchingProducts(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [productPickerSlideId, productQuery]);

  const handleLinkCatalogProduct = (slideId, product) => {
    const cleanName = String(product.name || '').trim();
    setSlides((prev) =>
      prev.map((s) =>
        s.id === slideId
          ? {
              ...s,
              linkedProductId: product._id,
              linkedProductName: cleanName,
              productName: s.productName || cleanName,
              composition: s.composition || product.composition || '',
              mrpLabel: s.mrpLabel || (product.mrp ? `MRP ₹${product.mrp}` : ''),
              ctaText: s.ctaText && s.ctaText !== 'Explore Products' ? s.ctaText : `Order ${cleanName.split(/\s+/)[0]}`,
              ctaLink: `/products/${product.slug || product._id}`
            }
          : s
      )
    );
    setHasUnsavedChanges(true);
    setProductPickerSlideId(null);
    setProductQuery('');
    notify(t('admin.heroSlider.linkedProductToast', 'Linked "{{name}}" to slide! Click "Save & Publish Live" when ready.', { name: cleanName }));
  };

  const handleSaveGeminiKey = async () => {
    const cleanKey = geminiKeyInput.trim();
    if (cleanKey.length < 12) {
      notify(t('admin.heroSlider.pasteGeminiKey', 'Please paste a valid Gemini API key.'), 'error');
      return;
    }
    const authToken = getAuthToken();
    if (!authToken) {
      notify(t('admin.heroSlider.tokenMissingRelogin', 'Admin session token missing. Please log in again.'), 'error');
      return;
    }
    setSavingKey(true);
    try {
      const res = await fetch('/api/ai/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ geminiApiKey: cleanKey })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAiConfig({
          checked: true,
          geminiConfigured: true,
          source: data.source || 'database',
          maskedKey: data.maskedKey || ''
        });
        setGeminiKeyInput('');
        setShowKeyConfig(false);
        notify(translateServerMessage(t, data.message, 'admin.heroSlider.geminiKeySaved', 'Gemini Vision API key saved! Click "Auto-Extract Content from Photo" now.'));
      } else {
        notify(translateServerMessage(t, data.message, 'admin.heroSlider.geminiKeySaveErr', 'Could not save API key (HTTP {{status}}). Ensure GoDaddy MySQL backend is running.', { status: res.status }), 'error');
      }
    } catch (err) {
      notify(t('admin.heroSlider.failedSaveApiKey', 'Failed to save API key: {{msg}}', { msg: translateServerMessage(t, err.message, 'errors.server.network', err.message) }), 'error');
    } finally {
      setSavingKey(false);
    }
  };

  const handleFitSlideToHeroBox = async (slideId, imageSrc) => {
    if (!imageSrc) return;
    setFittingMap((prev) => ({ ...prev, [slideId]: true }));
    notify(t('admin.heroSlider.regen16x9Notice', 'Re-generating full 16:9 Home Hero Box banner with content preserved...'));
    try {
      const { dataUrl, method, aiError } = await generateHeroBoxImageSmart(imageSrc, {
        authToken: getAuthToken(),
        forceRegenerate: true
      });
      updateSlide(slideId, { image: dataUrl, fitMode: 'cover' });
      if (method === 'ai-outpaint') {
        notify(t('admin.heroSlider.aiOutpaintRegenDone', 'AI Outpainted & re-generated a seamless full 16:9 Hero Box image! Click "Save & Publish Live".'));
      } else {
        notify(
          aiError
            ? t('admin.heroSlider.cleanedSidebarsAiNote', 'Cleaned sidebars & fitted 16:9 Studio Gradient (AI note: {{note}}). Click "Save & Publish Live".', { note: aiError })
            : t('admin.heroSlider.cleaned16x9Done', 'Re-generated clean 16:9 Home Hero Box banner! Click "Save & Publish Live" to update.')
        );
      }
    } catch (err) {
      notify(translateServerMessage(t, err.message, 'admin.heroSlider.errRecomposeCors', 'Could not re-compose image (CORS restricted remote URL — upload image directly instead).'), 'error');
    } finally {
      setFittingMap((prev) => ({ ...prev, [slideId]: false }));
    }
  };

  const handleFitAllSlidesToHeroBox = async () => {
    const valid = slides.filter((s) => s && s.image);
    if (valid.length === 0) return;
    setIsBulkFitting(true);
    let converted = 0;
    let aiCount = 0;
    const authToken = getAuthToken();
    const updated = [];
    for (const s of slides) {
      if (!s || !s.image) {
        updated.push(s);
        continue;
      }
      try {
        const { dataUrl, method } = await generateHeroBoxImageSmart(s.image, {
          authToken,
          forceRegenerate: true
        });
        updated.push({ ...s, image: dataUrl, fitMode: 'cover' });
        converted += 1;
        if (method === 'ai-outpaint') aiCount += 1;
      } catch (_) {
        updated.push(s);
      }
    }
    setSlides(updated);
    if (converted > 0) {
      setHasUnsavedChanges(true);
      notify(
        aiCount > 0
          ? t('admin.heroSlider.bulkAiFitDone', 'AI regenerated {{aiCount}} & fitted {{converted}} slide(s) cleanly to 16:9 Home Hero Box! Click "Save & Publish Live".', { aiCount, converted })
          : t('admin.heroSlider.bulkLocalFitDone', 'Re-generated {{converted}} slide(s) in exact 16:9 Home Hero Box dimensions! Click "Save & Publish Live".', { converted })
      );
    } else {
      notify(t('admin.heroSlider.corsExternalErr', 'Could not convert external image URLs due to browser CORS.'), 'error');
    }
    setIsBulkFitting(false);
  };

  const handleUploadAndAddSlide = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify(t('admin.heroSlider.invalidImageFile', 'Please upload a valid JPG, PNG, or WEBP image'), 'error');
      return;
    }
    const newSlideId = `slide-${Date.now()}`;
    try {
      const [instantCanvasUrl, aiSourceDataUrl] = await Promise.all([
        generateHeroBoxImageDataUrl(file),
        compressImageForAi(file)
      ]);
      setSlides((prev) => [
        {
          id: newSlideId,
          image: instantCanvasUrl,
          badge: '',
          title: '',
          subtitle: '',
          productName: '',
          composition: '',
          mrpLabel: '',
          schemeTag: '',
          highlights: [],
          linkedProductId: '',
          linkedProductName: '',
          aiExtracted: false,
          ctaText: '',
          ctaLink: '/products',
          fitMode: 'cover',
          enabled: true
        },
        ...prev
      ]);
      setHasUnsavedChanges(true);
      setFittingMap((prev) => ({ ...prev, [newSlideId]: true }));
      notify(t('admin.heroSlider.generatingBannerExtract', 'Generating seamless 16:9 Hero Box banner & extracting poster text...'));

      const [smartResult] = await Promise.all([
        generateHeroBoxImageSmart(file, { authToken: getAuthToken() }).catch(() => null),
        extractSlideFromImage(newSlideId, aiSourceDataUrl)
      ]);

      if (smartResult?.dataUrl) {
        updateSlide(newSlideId, { image: smartResult.dataUrl, fitMode: 'cover' });
        if (smartResult.method === 'ai-outpaint') {
          notify(t('admin.heroSlider.aiOutpaintCreated', 'AI Outpainted a brand-new 16:9 Hero Box banner keeping all inner content intact!'));
        }
      }
    } catch (err) {
      notify(translateServerMessage(t, err.message, 'admin.heroSlider.errProcessImage', 'Could not process image'), 'error');
    } finally {
      setFittingMap((prev) => ({ ...prev, [newSlideId]: false }));
    }
  };

  const updateSlide = (id, patch) => {
    setSlides((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setHasUnsavedChanges(true);
  };

  const moveSlide = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setHasUnsavedChanges(true);
  };

  const removeSlide = (id) => {
    setSlides((prev) => prev.filter((s) => s.id !== id));
    setHasUnsavedChanges(true);
  };

  const handleFileUpload = async (id, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify(t('admin.heroSlider.invalidImageFile', 'Please upload a valid JPG, PNG, or WEBP image'), 'error');
      return;
    }
    setFittingMap((prev) => ({ ...prev, [id]: true }));
    try {
      const [instantCanvasUrl, aiSourceDataUrl] = await Promise.all([
        generateHeroBoxImageDataUrl(file),
        compressImageForAi(file)
      ]);
      updateSlide(id, { image: instantCanvasUrl, fitMode: 'cover' });
      notify(t('admin.heroSlider.generatingBannerReading', 'Generating seamless 16:9 Hero Box image & reading poster...'));

      const [smartResult] = await Promise.all([
        generateHeroBoxImageSmart(file, { authToken: getAuthToken() }).catch(() => null),
        extractSlideFromImage(id, aiSourceDataUrl)
      ]);

      if (smartResult?.dataUrl) {
        updateSlide(id, { image: smartResult.dataUrl, fitMode: 'cover' });
        if (smartResult.method === 'ai-outpaint') {
          notify(t('admin.heroSlider.aiOutpaintPreserved', 'AI Outpainted a brand-new 16:9 Hero Box banner with inner content preserved!'));
        }
      }
    } catch (err) {
      notify(translateServerMessage(t, err.message, 'admin.heroSlider.errProcessImage', 'Could not process image'), 'error');
    } finally {
      setFittingMap((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleSave = async () => {
    const validSlides = slides.filter((s) => s.image && s.image.trim().length > 0);
    const authToken = getAuthToken();
    if (!authToken) {
      notify(t('admin.heroSlider.tokenMissingSave', 'Admin session token missing. Please sign out and log in again.'), 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/settings/banners', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          homeHeroImage: bannersMeta.homeHeroImage,
          aboutHeroImage: bannersMeta.aboutHeroImage,
          quickOrderBannerImage: bannersMeta.quickOrderBannerImage,
          heroSlides: validSlides
        })
      });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (_) {
        data = { message: `Server returned HTTP ${res.status}` };
      }
      if (res.ok && data.success) {
        if (Array.isArray(data.banners?.heroSlides)) {
          setSlides(data.banners.heroSlides);
          setBannersMeta(data.banners);
          setCachedBanners(data.banners);
        }
        setHasUnsavedChanges(false);
        broadcastLiveEvent(SYNC_EVENTS.SETTINGS_UPDATED, { source: 'hero-slider' });
        notify(t('admin.heroSlider.savedPublished', 'Hero Slider saved and published live!'));
      } else {
        notify(translateServerMessage(t, data.message, 'admin.heroSlider.errSaveHttp', 'Failed to save Hero Slider (HTTP {{status}})', { status: res.status }), 'error');
      }
    } catch (err) {
      notify(t('admin.heroSlider.errSaveNetwork', 'Network error while saving slides: {{msg}}', { msg: translateServerMessage(t, err.message, 'errors.server.network', err.message) }), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setSlides(DEFAULT_SLIDES);
    setHasUnsavedChanges(true);
    notify(t('admin.heroSlider.defaultsRestored', 'Default banners restored in editor. Click "Save & Publish Live" to apply.'));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <h2 style={{ fontSize: '1.55rem', color: 'var(--primary-blue)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ImageIcon size={24} /> {t('admin.heroSlider.heading', 'Home Hero Slider Manager')}
            </h2>
            <span style={{ fontSize: '0.74rem', backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', padding: '3px 10px', borderRadius: '12px', fontWeight: '700' }}>
              {t('admin.heroSlider.autoGenBadge', 'Auto-Generate 16:9 Hero Box')}
            </span>
          </div>
          <p style={{ color: 'var(--text-medium)', fontSize: '0.88rem', margin: 0, maxWidth: '720px' }}>
            {t('admin.heroSlider.subtitleDesc', 'Upload any pharma poster (square, portrait, or wide). It automatically generates a seamless 1280×720 (16:9) Home Hero Box banner with zero ugly sidebars and reads text via AI Vision.')}
          </p>
        </div>

        <div className="np-btn-group" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowKeyConfig((v) => !v)}
            className="btn btn-outline btn-sm"
            style={{
              padding: '9px 13px',
              borderRadius: '10px',
              gap: '6px',
              borderColor: aiConfig.geminiConfigured ? 'var(--border-medium)' : '#d97706',
              color: aiConfig.geminiConfigured ? 'var(--text-dark)' : '#b45309',
              backgroundColor: aiConfig.geminiConfigured ? 'transparent' : 'rgba(245, 158, 11, 0.1)',
              fontWeight: '700'
            }}
            title={t('admin.heroSlider.apiKeyTitle', 'Configure Gemini Vision API Key for AI poster text extraction')}
          >
            <KeyRound size={15} />
            <span>{aiConfig.geminiConfigured ? t('admin.heroSlider.aiKeyBtn', 'AI Key') : t('admin.heroSlider.setAiKeyBtn', 'Set AI Key')}</span>
          </button>
          {slides.length > 0 && (
            <button
              type="button"
              onClick={handleFitAllSlidesToHeroBox}
              disabled={isBulkFitting}
              className="btn btn-outline btn-sm"
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                gap: '6px',
                borderColor: '#0284c7',
                color: '#0284c7',
                backgroundColor: 'rgba(2, 132, 199, 0.08)',
                fontWeight: '700'
              }}
              title={t('admin.heroSlider.regenAllTitle', 'Re-generate all existing slides into exact 16:9 (1280x720) Home Hero Box fit')}
            >
              {isBulkFitting ? <RefreshCw size={15} className="animate-spin" /> : <Maximize2 size={15} />}
              <span>{isBulkFitting ? t('admin.heroSlider.fittingBtn', 'Fitting...') : t('admin.heroSlider.fitAllBtn', 'Fit All to 16:9 Box')}</span>
            </button>
          )}
          {slides.some((s) => s.image && (!String(s.title || '').trim() || !String(s.subtitle || '').trim())) && (
            <button
              type="button"
              onClick={handleBulkAutoFillBlankSlides}
              disabled={isBulkExtracting}
              className="btn btn-outline btn-sm"
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                gap: '6px',
                borderColor: '#0f766e',
                color: '#0f766e',
                backgroundColor: 'rgba(15, 118, 110, 0.08)',
                fontWeight: '700'
              }}
              title={t('admin.heroSlider.aiVisionAllTitle', 'Run AI Vision on all slides that still have blank headlines or subtitles')}
            >
              {isBulkExtracting ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
              <span>
                {isBulkExtracting
                  ? t('admin.heroSlider.aiExtractingBtn', 'AI Extracting...')
                  : t('admin.heroSlider.autoFillBlankBtn', 'Auto-Fill Blank Slides ({{count}})', {
                      count: slides.filter((s) => s.image && (!String(s.title || '').trim() || !String(s.subtitle || '').trim())).length,
                    })}
              </span>
            </button>
          )}
          <button type="button" onClick={handleResetDefaults} className="btn btn-outline btn-sm" style={{ padding: '9px 14px', borderRadius: '10px', gap: '6px' }}>
            <RotateCcw size={15} /> {t('admin.heroSlider.resetDefaultsBtn', 'Reset Defaults')}
          </button>
          <label
            className="btn btn-outline btn-sm"
            style={{ padding: '9px 14px', borderRadius: '10px', gap: '6px', borderColor: '#059669', color: '#059669', cursor: 'pointer', margin: 0 }}
          >
            <Upload size={15} /> {t('admin.heroSlider.uploadPhotoSlideBtn', 'Upload Photo Slide')}
            <input type="file" accept="image/*" onChange={handleUploadAndAddSlide} style={{ display: 'none' }} />
          </label>
          <button type="button" onClick={handleAddSlide} className="btn btn-outline btn-sm" style={{ padding: '9px 14px', borderRadius: '10px', gap: '6px', borderColor: 'var(--primary-blue)', color: 'var(--primary-blue)' }}>
            <Plus size={16} /> {t('admin.heroSlider.addSlideBtn', 'Add Slide')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary"
            style={{
              padding: '10px 20px',
              gap: '8px',
              fontSize: '0.88rem',
              fontWeight: '700',
              borderRadius: '10px',
              boxShadow: hasUnsavedChanges ? '0 0 0 3px rgba(34, 197, 94, 0.35)' : undefined
            }}
          >
            <Save size={16} />{' '}
            {saving
              ? t('admin.heroSlider.publishingBtn', 'Publishing...')
              : hasUnsavedChanges
              ? t('admin.heroSlider.savePublishDirtyBtn', 'Save & Publish Live *')
              : t('admin.heroSlider.savePublishBtn', 'Save & Publish Live')}
          </button>
        </div>
      </div>

      {showKeyConfig && (
        <div
          className="card"
          style={{
            padding: '14px 16px',
            borderRadius: '12px',
            border: '1px solid rgba(15, 118, 110, 0.3)',
            backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px',
            justifyContent: 'space-between'
          }}
        >
          <div style={{ flex: '1 1 280px', minWidth: 0 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <KeyRound size={15} /> {t('admin.heroSlider.geminiKeyBoxTitle', 'Gemini Vision API Key (Live Server Extraction)')}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-medium)', marginTop: '2px' }}>
              {aiConfig.geminiConfigured
                ? t('admin.heroSlider.geminiKeyActiveHint', 'Active key ({{source}}{{masked}}). Paste a new key only if you want to rotate it.', {
                    source: aiConfig.source,
                    masked: aiConfig.maskedKey ? `: ${aiConfig.maskedKey}` : '',
                  })
                : t('admin.heroSlider.geminiKeyMissingHint', 'Live backend needs a Gemini API key saved once in MySQL / .env so Auto-Extract works in production.')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flex: '1 1 320px', maxWidth: '460px' }}>
            <input
              type="password"
              className="no-uppercase"
              data-no-uppercase="true"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder={t('admin.heroSlider.apiKeyPlaceholder', 'Paste Gemini API Key (AIza...)')}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '8px 11px',
                borderRadius: '8px',
                border: '1px solid var(--border-medium)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-dark)',
                fontSize: '0.82rem'
              }}
            />
            <button
              type="button"
              onClick={handleSaveGeminiKey}
              disabled={savingKey}
              className="btn btn-primary btn-sm"
              style={{ borderRadius: '8px', padding: '8px 14px', whiteSpace: 'nowrap' }}
            >
              {savingKey ? t('admin.heroSlider.savingKeyBtn', 'Saving...') : t('admin.heroSlider.saveAiKeyBtn', 'Save AI Key')}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          role={statusMsg.type === 'error' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: statusMsg.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${statusMsg.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
            color: statusMsg.type === 'error' ? '#991b1b' : '#166534',
            fontSize: '0.88rem',
            fontWeight: '600'
          }}
        >
          {statusMsg.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-light)' }}>
          {t('admin.heroSlider.loadingSettings', 'Loading Hero Slider settings...')}
        </div>
      ) : slides.length === 0 ? (
        <div className="card" style={{ padding: '42px 20px', textAlign: 'center' }}>
          <ImageIcon size={40} style={{ color: 'var(--text-light)', marginBottom: '10px' }} />
          <h3 style={{ margin: '0 0 6px', color: 'var(--text-dark)' }}>{t('admin.heroSlider.noSlides', 'No Custom Slides Configured')}</h3>
          <p style={{ margin: '0 0 16px', color: 'var(--text-medium)', fontSize: '0.88rem' }}>
            {t('admin.heroSlider.noSlidesHint', 'Click "Add Slide" to upload your first custom hero photo, then save.')}
          </p>
          <button type="button" onClick={handleAddSlide} className="btn btn-primary btn-sm">
            <Plus size={16} /> {t('admin.heroSlider.addFirstSlideBtn', 'Add First Slide')}
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              className="card"
              style={{
                padding: '18px',
                border: slide.enabled ? '1px solid var(--border-light)' : '1px dashed var(--border-medium)',
                opacity: slide.enabled ? 1 : 0.72
              }}
            >
              {/* Slide Top Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingBottom: '12px', marginBottom: '14px', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ padding: '3px 10px', borderRadius: '6px', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', color: 'var(--primary-blue)', fontSize: '0.76rem', fontWeight: '700', fontFamily: 'var(--font-family-mono)' }}>
                    {t('admin.heroSlider.slideNumber', 'Slide #{{num}}', { num: index + 1 })}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: '700', color: slide.enabled ? '#059669' : 'var(--text-light)' }}>
                    {slide.enabled ? t('admin.heroSlider.activeOnHome', '● Active on Home') : t('admin.heroSlider.hiddenStatus', '○ Hidden')}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => moveSlide(index, -1)}
                    disabled={index === 0}
                    title={t('admin.heroSlider.moveUp', 'Move Up')}
                    style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-surface-alt)', color: 'var(--text-dark)', opacity: index === 0 ? 0.4 : 1 }}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(index, 1)}
                    disabled={index === slides.length - 1}
                    title={t('admin.heroSlider.moveDown', 'Move Down')}
                    style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-surface-alt)', color: 'var(--text-dark)', opacity: index === slides.length - 1 ? 0.4 : 1 }}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSlide(slide.id, { enabled: !slide.enabled })}
                    title={slide.enabled ? t('admin.heroSlider.hideSlide', 'Hide slide') : t('admin.heroSlider.showSlide', 'Show slide')}
                    style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-surface-alt)', color: 'var(--text-dark)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    {slide.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                    <span>{slide.enabled ? t('admin.heroSlider.visibleLabel', 'Visible') : t('admin.heroSlider.hiddenLabel', 'Hidden')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSlide(slide.id)}
                    title={t('admin.heroSlider.deleteSlide', 'Delete Slide')}
                    style={{ padding: '6px 9px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626' }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Split: Adaptive Live Preview + Form Controls */}
              <div className="admin-contact-split" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)', gap: '18px', alignItems: 'start' }}>
                {/* Left: Live Adaptive Preview */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: '16 / 9',
                      borderRadius: '14px',
                      overflow: 'hidden',
                      backgroundColor: '#08111f',
                      border: '1px solid var(--border-light)'
                    }}
                  >
                    {slide.image ? (
                      <>
                        {slide.fitMode !== 'cover' && (
                          <img
                            src={slide.image}
                            alt=""
                            aria-hidden="true"
                            className="np-slide-bg-blur"
                          />
                        )}
                        <img
                          src={slide.image}
                          alt={slide.title || `Slide ${index + 1}`}
                          className={slide.fitMode === 'cover' ? 'np-slide-fg-cover' : 'np-slide-fg-fit'}
                        />
                      </>
                    ) : null}
                    {fittingMap[slide.id] && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          zIndex: 4,
                          backgroundColor: 'rgba(8, 17, 31, 0.72)',
                          backdropFilter: 'blur(4px)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          color: '#ffffff',
                          fontSize: '0.84rem',
                          fontWeight: '700',
                          textAlign: 'center',
                          padding: '12px'
                        }}
                      >
                        <RefreshCw size={22} className="animate-spin" style={{ color: '#5eead4' }} />
                        <span>{t('admin.heroSlider.generating16x9', 'Generating seamless 16:9 Hero Box...')}</span>
                      </div>
                    )}
                    {(slide.badge || slide.title || slide.subtitle || slide.ctaText) && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          zIndex: 2,
                          background: 'linear-gradient(180deg, rgba(8,17,31,0.05) 0%, rgba(8,17,31,0.85) 100%)',
                          padding: '14px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'flex-end'
                        }}
                      >
                        {slide.badge && (
                          <span style={{ alignSelf: 'flex-start', fontSize: '0.62rem', fontWeight: '700', color: '#5eead4', background: 'rgba(15, 118, 110, 0.25)', border: '1px solid rgba(45, 212, 191, 0.4)', padding: '2px 8px', borderRadius: '6px', marginBottom: '4px' }}>
                            {slide.badge}
                          </span>
                        )}
                        {slide.title && (
                          <div style={{ color: '#ffffff', fontWeight: '800', fontSize: '0.96rem', lineHeight: 1.2 }}>
                            {slide.title}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Upload File + Fit Mode + AI Auto-Fill */}
                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '9px 12px',
                        borderRadius: '9px',
                        backgroundColor: 'rgba(12, 61, 108, 0.08)',
                        color: 'var(--primary-blue)',
                        border: '1px solid rgba(12, 61, 108, 0.22)',
                        fontWeight: '700',
                        fontSize: '0.8rem',
                        cursor: 'pointer'
                      }}
                    >
                      <Upload size={15} />
                      <span>{t('admin.heroSlider.uploadPhoto', 'Upload Photo')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(slide.id, e)}
                        style={{ display: 'none' }}
                      />
                    </label>

                    <select
                      value={slide.fitMode === 'cover' ? 'cover' : 'fit'}
                      onChange={(e) => updateSlide(slide.id, { fitMode: e.target.value })}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '9px',
                        border: '1px solid var(--border-medium)',
                        backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-dark)',
                        fontSize: '0.8rem',
                        fontWeight: '600'
                      }}
                    >
                      <option value="cover">{t('admin.heroSlider.heroBoxFullFit', '16:9 Hero Box (Full Fit)')}</option>
                      <option value="fit">{t('admin.heroSlider.autoFit', 'Auto-Fit (No Crop)')}</option>
                    </select>
                  </div>

                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => extractSlideFromImage(slide.id, slide.image)}
                      disabled={Boolean(extractingMap[slide.id]) || !slide.image}
                      style={{
                        width: '100%',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '7px',
                        padding: '9px 12px',
                        borderRadius: '9px',
                        border: '1px solid rgba(15, 118, 110, 0.38)',
                        backgroundColor: extractingMap[slide.id] ? 'rgba(15, 118, 110, 0.16)' : 'rgba(15, 118, 110, 0.08)',
                        color: '#0f766e',
                        fontWeight: '700',
                        fontSize: '0.82rem',
                        cursor: extractingMap[slide.id] ? 'wait' : 'pointer'
                      }}
                    >
                      {extractingMap[slide.id] ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
                      <span>{extractingMap[slide.id] ? t('admin.heroSlider.readingPoster', 'Reading Poster...') : t('admin.heroSlider.autoExtractText', '✨ Auto-Extract Text')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleFitSlideToHeroBox(slide.id, slide.image)}
                      disabled={Boolean(fittingMap[slide.id]) || !slide.image}
                      title={t('admin.heroSlider.regenSingleTitle', 'Re-generate this image to exact 1280x720 (16:9) Home Hero Box size')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '9px 11px',
                        borderRadius: '9px',
                        border: '1px solid rgba(2, 132, 199, 0.35)',
                        backgroundColor: 'rgba(2, 132, 199, 0.08)',
                        color: '#0284c7',
                        fontWeight: '700',
                        fontSize: '0.78rem',
                        cursor: fittingMap[slide.id] ? 'wait' : 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {fittingMap[slide.id] ? <RefreshCw size={14} className="animate-spin" /> : <Maximize2 size={14} />}
                      <span>{fittingMap[slide.id] ? t('admin.heroSlider.generatingBtn', 'Generating...') : t('admin.heroSlider.ai16x9BoxBtn', '✨ AI 16:9 Box')}</span>
                    </button>
                  </div>
                </div>

                {/* Right: Slide Fields */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                      {t('admin.heroSlider.imageUrlLabel', 'Image URL or Uploaded Data')} <span className="required-star">*</span>
                    </label>
                    <input
                      type="text"
                      className="no-uppercase"
                      data-no-uppercase="true"
                      value={slide.image?.startsWith('data:') ? t('admin.heroSlider.uploadedCustomImage', '[Uploaded Custom Image]') : (slide.image || '')}
                      onChange={(e) => {
                        if (!e.target.value.startsWith('[Uploaded') && e.target.value !== t('admin.heroSlider.uploadedCustomImage', '[Uploaded Custom Image]')) {
                          updateSlide(slide.id, { image: e.target.value });
                        }
                      }}
                      placeholder={t('admin.heroSlider.imageUrlPlaceholder', '/banners/hero-banner-2.jpg or https://...')}
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                    />
                  </div>

                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        {t('admin.heroSlider.badgePillLabel', 'Badge Pill (Optional)')}
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.badge || ''}
                        onChange={(e) => updateSlide(slide.id, { badge: e.target.value })}
                        placeholder={t('admin.heroSlider.badgePillPlaceholder', 'E.g., NEW LAUNCH')}
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        {t('admin.heroSlider.headlineLabel', 'Headline (Optional)')}
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.title || ''}
                        onChange={(e) => updateSlide(slide.id, { title: e.target.value })}
                        placeholder={t('admin.heroSlider.headlinePlaceholder', 'Leave blank for pure image banner')}
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                      {t('admin.heroSlider.subtitleLabel', 'Subtitle (Optional)')}
                    </label>
                    <input
                      type="text"
                      className="no-uppercase"
                      data-no-uppercase="true"
                      value={slide.subtitle || ''}
                      onChange={(e) => updateSlide(slide.id, { subtitle: e.target.value })}
                      placeholder={t('admin.heroSlider.subtitlePlaceholder', 'Short description...')}
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                    />
                  </div>

                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        {t('admin.heroSlider.buttonTextLabel', 'Button Text (Optional)')}
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.ctaText || ''}
                        onChange={(e) => updateSlide(slide.id, { ctaText: e.target.value })}
                        placeholder={t('admin.heroSlider.buttonTextPlaceholder', 'E.g., Order Now')}
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        {t('admin.heroSlider.buttonLinkLabel', 'Button Link')}
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.ctaLink || ''}
                        onChange={(e) => updateSlide(slide.id, { ctaLink: e.target.value })}
                        placeholder={t('admin.heroSlider.buttonLinkPlaceholder', '/products or /quick-order')}
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                  </div>

                  {/* Extra Manual / Auto-Extracted Product & Promo Metadata */}
                  <div
                    style={{
                      marginTop: '4px',
                      padding: '12px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
                      border: '1px solid var(--border-light, #e2e8f0)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--primary-blue)', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Package size={14} /> {t('admin.heroSlider.posterMetadataTitle', 'Product Link & Poster Metadata (Editable)')}
                      </span>
                      {slide.aiExtracted && (
                        <span style={{ fontSize: '0.68rem', fontWeight: '700', padding: '2px 8px', borderRadius: '10px', backgroundColor: 'rgba(15, 118, 110, 0.14)', color: '#0f766e' }}>
                          {t('admin.heroSlider.aiExtractedBadge', 'AI Extracted')}
                        </span>
                      )}
                    </div>

                    <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                          {t('admin.heroSlider.productNameLabel', 'Product / Brand Name')}
                        </label>
                        <input
                          type="text"
                          className="no-uppercase"
                          data-no-uppercase="true"
                          value={slide.productName || ''}
                          onChange={(e) => updateSlide(slide.id, { productName: e.target.value })}
                          placeholder={t('admin.heroSlider.productNamePlaceholder', 'E.g., Levniya-500 Tablets')}
                          style={{ padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.82rem' }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                          {t('admin.heroSlider.saltCompositionLabel', 'Salt Composition')}
                        </label>
                        <input
                          type="text"
                          className="no-uppercase"
                          data-no-uppercase="true"
                          value={slide.composition || ''}
                          onChange={(e) => updateSlide(slide.id, { composition: e.target.value })}
                          placeholder={t('admin.heroSlider.saltCompositionPlaceholder', 'E.g., Levetiracetam I.P. 500 mg')}
                          style={{ padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.82rem' }}
                        />
                      </div>
                    </div>

                    <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                          {t('admin.heroSlider.mrpPillLabel', 'MRP / Price Pill')}
                        </label>
                        <input
                          type="text"
                          className="no-uppercase"
                          data-no-uppercase="true"
                          value={slide.mrpLabel || ''}
                          onChange={(e) => updateSlide(slide.id, { mrpLabel: e.target.value })}
                          placeholder={t('admin.heroSlider.mrpPillPlaceholder', 'E.g., MRP ₹139.60')}
                          style={{ padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.82rem' }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                          {t('admin.heroSlider.launchTagLabel', 'Launch / Scheme Tag')}
                        </label>
                        <input
                          type="text"
                          className="no-uppercase"
                          data-no-uppercase="true"
                          value={slide.schemeTag || ''}
                          onChange={(e) => updateSlide(slide.id, { schemeTag: e.target.value })}
                          placeholder={t('admin.heroSlider.launchTagPlaceholder', 'E.g., Newly Launched / 10+1 Free')}
                          style={{ padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.82rem' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        {t('admin.heroSlider.highlightsLabel', 'Key Highlights / Benefits (comma-separated, shown as pills on Hero)')}
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={
                          draftHighlightsMap[slide.id] !== undefined
                            ? draftHighlightsMap[slide.id]
                            : (Array.isArray(slide.highlights) ? slide.highlights.join(', ') : '')
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          setDraftHighlightsMap((prev) => ({ ...prev, [slide.id]: raw }));
                          updateSlide(slide.id, {
                            highlights: raw
                              .split(',')
                              .map((part) => part.trim())
                              .filter(Boolean)
                              .slice(0, 4)
                          });
                        }}
                        onBlur={() =>
                          setDraftHighlightsMap((prev) => {
                            const next = { ...prev };
                            delete next[slide.id];
                            return next;
                          })
                        }
                        placeholder={t('admin.heroSlider.highlightsPlaceholder', 'E.g., Seizure Control, Epilepsy Management, WHO-GMP')}
                        style={{ padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.82rem' }}
                      />
                    </div>

                    {/* Linked Catalog Product Selector */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                          {t('admin.heroSlider.linkedCatalogProduct', 'Linked Catalog Product:')}
                        </span>
                        {slide.linkedProductId && slide.linkedProductName ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(2, 132, 199, 0.12)', border: '1px solid rgba(2, 132, 199, 0.35)', color: '#0284c7', padding: '3px 9px', borderRadius: '8px', fontSize: '0.76rem', fontWeight: '700' }}>
                            <Package size={12} />
                            <span>{slide.linkedProductName}</span>
                            <button
                              type="button"
                              onClick={() => updateSlide(slide.id, { linkedProductId: '', linkedProductName: '' })}
                              title={t('admin.heroSlider.unlinkProduct', 'Unlink product')}
                              style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>{t('admin.heroSlider.notLinkedCatalog', 'Not linked to a specific catalog item')}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setProductPickerSlideId((cur) => (cur === slide.id ? null : slide.id));
                            setProductQuery(slide.productName || '');
                          }}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.74rem', borderRadius: '7px', gap: '5px' }}
                        >
                          <Search size={12} />
                          {productPickerSlideId === slide.id
                            ? t('admin.heroSlider.closePicker', 'Close Picker')
                            : slide.linkedProductId
                            ? t('admin.heroSlider.changeProduct', 'Change Product')
                            : t('admin.heroSlider.linkCatalogProductBtn', 'Link Catalog Product')}
                        </button>
                      </div>

                      {productPickerSlideId === slide.id && (
                        <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-card)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ position: 'relative' }}>
                            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                            <input
                              type="text"
                              className="no-uppercase"
                              data-no-uppercase="true"
                              value={productQuery}
                              onChange={(e) => setProductQuery(e.target.value)}
                              placeholder={t('admin.heroSlider.searchCatalogPlaceholder', 'Search catalog by brand name or salt...')}
                              style={{ width: '100%', padding: '7px 10px 7px 32px', borderRadius: '7px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.82rem' }}
                            />
                          </div>
                          <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {isSearchingProducts ? (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', padding: '6px' }}>{t('admin.heroSlider.searchingCatalog', 'Searching live catalog...')}</div>
                            ) : productResults.length === 0 ? (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', padding: '6px' }}>
                                {t('admin.heroSlider.noMatchingProduct', 'No matching product found in catalog — you can still type product info & link manually.')}
                              </div>
                            ) : (
                              productResults.map((prod) => (
                                <button
                                  key={prod._id}
                                  type="button"
                                  onClick={() => handleLinkCatalogProduct(slide.id, prod)}
                                  style={{
                                    textAlign: 'left',
                                    padding: '7px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid var(--border-light)',
                                    backgroundColor: 'var(--bg-surface-alt)',
                                    color: 'var(--text-dark)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '8px',
                                    fontSize: '0.78rem'
                                  }}
                                >
                                  <span style={{ fontWeight: '700', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {prod.name}
                                  </span>
                                  <span style={{ color: 'var(--text-medium)', flexShrink: 0, fontSize: '0.72rem' }}>
                                    {prod.company || prod.brand}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
