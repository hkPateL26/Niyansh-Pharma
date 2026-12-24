const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const dns = require('dns').promises;
const { protect, adminOnly, superAdminOnly, optionalProtect, checkPermission } = require('../middleware/authMiddleware');
const { analyzeProductImage, UNVERIFIED_PRODUCT_MESSAGE } = require('../utils/aiProductAnalyzer');
const Product = require('../models/Product');
const ChatSession = require('../models/ChatSession');
const SiteSetting = require('../models/SiteSetting');
const AiQueryLog = require('../models/AiQueryLog');
const {
  detectLanguage,
  isPharmaDomainQuery,
  detectIntent,
  searchCatalogAndContext,
  sanitizeProductForAI,
  buildSystemInstruction,
  trySafeMathExpression,
  lookupPublicKnowledge,
  generateSmartFallbackReply,
  getLiveSettings,
  getCatalogVocabulary,
  clearEngineCaches,
} = require('../utils/aiCatalogEngine');
const { detectPromptInjection } = require('../utils/pharmaKnowledgeBase');
const {
  GEMINI_FUNCTION_DECLARATIONS,
  detectAccountOrCartQuery,
  executeAgentTool,
  parseCartRequestText,
  formatDeterministicToolReply,
} = require('../utils/aiAgentTools');

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LEN = 6 * 1024 * 1024; // ~4.5MB binary
const MAX_MESSAGE_LEN = 4000;

// In-memory sliding-window rate limiter (per IP) to protect AI & DB endpoints
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 40;
const rateLimitStore = new Map();

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (cfIp && typeof cfIp === 'string') return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (xff && typeof xff === 'string') return xff.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function timingSafeTokenMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkRateLimit(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const timestamps = (rateLimitStore.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitStore.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitStore.set(ip, timestamps);
  // Periodic pruning so Map never grows unbounded
  if (rateLimitStore.size > 2000) {
    for (const [key, list] of rateLimitStore.entries()) {
      if (list.every((ts) => now - ts >= RATE_LIMIT_WINDOW_MS)) {
        rateLimitStore.delete(key);
      }
    }
  }
  return true;
}

function isUserAuthorisedForWholesale(user) {
  if (!user || user.isActive === false) return false;
  if (user.role === 'admin' || user.role === 'superadmin') return true;
  return Boolean(user.isApproved === true || user.status === 'approved');
}

/**
 * Format verified Gemini grounding source citations if Google Search tool returned metadata.
 */
function formatGroundingSources(candidate) {
  const chunks = candidate?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks) || chunks.length === 0) return '';

  const links = [];
  const seen = new Set();
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      links.push(`• ${title}: ${uri}`);
      if (links.length >= 4) break;
    }
  }

  return links.length > 0 ? `\n\n**Sources:**\n${links.join('\n')}` : '';
}

// Cached Gemini API Key resolver: uses env first, then MySQL SiteSetting ('ai_credentials')
let cachedDbGeminiKey = { value: '', fetchedAt: 0 };

function clearGeminiKeyCache() {
  cachedDbGeminiKey = { value: '', fetchedAt: 0 };
}

async function getResolvedGeminiApiKey() {
  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (envKey) return { apiKey: envKey, source: 'env' };

  const now = Date.now();
  if (now - cachedDbGeminiKey.fetchedAt < 60 * 1000) {
    return {
      apiKey: cachedDbGeminiKey.value,
      source: cachedDbGeminiKey.value ? 'database' : 'none',
    };
  }

  try {
    const doc = await SiteSetting.findOne({ key: 'ai_credentials' });
    const dbKey = String(doc?.value?.geminiApiKey || '').trim();
    cachedDbGeminiKey = { value: dbKey, fetchedAt: now };
    return { apiKey: dbKey, source: dbKey ? 'database' : 'none' };
  } catch (err) {
    return { apiKey: '', source: 'none' };
  }
}

/**
 * Call Google Gemini REST API with multi-turn contents, optional inline image, and optional Google Search grounding.
 */
async function callGemini({
  contents,
  systemInstruction,
  maxOutputTokens = 2048,
  temperature = 0.5,
  enableWebSearch = false,
  responseMimeType = null,
  functionDeclarations = null,
}) {
  const { apiKey } = await getResolvedGeminiApiKey();
  if (!apiKey) return { text: null, functionCalls: [], rawParts: [], usedWebSearch: false, errorStatus: 503, errorMessage: 'GEMINI_API_KEY is not configured' };

  const models = GEMINI_MODELS;
  const attempts =
    enableWebSearch && !functionDeclarations
      ? [
          { model: models[0], useSearch: true },
          ...models.map((model) => ({ model, useSearch: false })),
        ]
      : models.map((model) => ({ model, useSearch: false }));
  const OVERALL_DEADLINE_MS = 24000;
  const deadlineAt = Date.now() + OVERALL_DEADLINE_MS;
  let lastErrorStatus = 0;
  let lastErrorMessage = '';

  for (const { model, useSearch } of attempts) {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < 1500) break;
    const perAttemptMs = Math.min(useSearch ? 10000 : 12000, remainingMs);
    let timeoutId = null;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const payload = {
        contents,
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      };

      if (responseMimeType && !useSearch) {
        payload.generationConfig.responseMimeType = responseMimeType;
      }
      if (model.startsWith('gemini-2.5')) {
        payload.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      if (systemInstruction) {
        payload.systemInstruction = {
          parts: [{ text: systemInstruction }],
        };
      }

      if (functionDeclarations && functionDeclarations.length > 0) {
        payload.tools = [{ functionDeclarations }];
      } else if (useSearch) {
        payload.tools = [{ google_search: {} }];
      }

      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), perAttemptMs);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      timeoutId = null;

      if (res.ok) {
        const data = await res.json();
        const candidate = data?.candidates?.[0];
        const rawParts = candidate?.content?.parts || [];
        const functionCalls = rawParts
          .filter((p) => p?.functionCall)
          .map((p) => p.functionCall);
        const text = rawParts
          .filter((p) => !p?.thought && typeof p?.text === 'string')
          .map((p) => p.text)
          .join('')
          .trim();
        if (functionCalls.length > 0 || text) {
          const sources = useSearch ? formatGroundingSources(candidate) : '';
          return {
            text: text ? `${text}${sources}`.trim() : null,
            functionCalls,
            rawParts,
            usedWebSearch: useSearch,
            modelUsed: model,
          };
        }
      } else {
        lastErrorStatus = res.status;
        const errorText = await res.text();
        try {
          const parsedErr = JSON.parse(errorText);
          lastErrorMessage = parsedErr?.error?.message || errorText.slice(0, 180);
        } catch (_) {
          lastErrorMessage = errorText.slice(0, 180);
        }
        console.warn(`Gemini API (${model}, search=${useSearch}) returned status ${res.status}:`, errorText);
        if (res.status === 401 || res.status === 403) break;
      }
    } catch (err) {
      lastErrorMessage = err.message || 'Network request failed';
      console.warn(`Gemini call error on ${model} (search=${useSearch}):`, err.message);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  return { text: null, functionCalls: [], rawParts: [], usedWebSearch: false, errorStatus: lastErrorStatus || 502, errorMessage: lastErrorMessage };
}

/**
 * Stream Google Gemini tokens via SSE (`streamGenerateContent?alt=sse`).
 */
async function streamGemini({
  contents,
  systemInstruction,
  maxOutputTokens = 2048,
  temperature = 0.5,
  enableWebSearch = false,
  onDelta,
  abortSignal,
}) {
  const { apiKey } = await getResolvedGeminiApiKey();
  if (!apiKey) return { text: null, usedWebSearch: false };

  const attempts = enableWebSearch
    ? [
        { model: GEMINI_MODELS[0], useSearch: true },
        ...GEMINI_MODELS.map((model) => ({ model, useSearch: false })),
      ]
    : GEMINI_MODELS.map((model) => ({ model, useSearch: false }));
  const OVERALL_DEADLINE_MS = 28000;
  const deadlineAt = Date.now() + OVERALL_DEADLINE_MS;

  for (const { model, useSearch } of attempts) {
    if (abortSignal?.aborted) return { text: null, usedWebSearch: false, aborted: true };
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < 1500) break;
    const perAttemptMs = Math.min(useSearch ? 12000 : 18000, remainingMs);
    let timeoutId = null;
    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    if (abortSignal) abortSignal.addEventListener('abort', onParentAbort, { once: true });

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      const payload = {
        contents,
        generationConfig: { temperature, maxOutputTokens },
      };

      if (model.startsWith('gemini-2.5')) {
        payload.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }
      if (systemInstruction) {
        payload.systemInstruction = { parts: [{ text: systemInstruction }] };
      }
      if (useSearch) {
        payload.tools = [{ google_search: {} }];
      }

      timeoutId = setTimeout(() => controller.abort(), perAttemptMs);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      timeoutId = null;
      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        console.warn(`Gemini stream (${model}, search=${useSearch}) status ${res.status}:`, errText);
        if (res.status === 401 || res.status === 403) break;
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';
      let lastCandidate = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(jsonStr);
            const candidate = parsed?.candidates?.[0];
            if (candidate) lastCandidate = candidate;
            const chunkText = (candidate?.content?.parts || [])
              .filter((p) => !p?.thought && typeof p?.text === 'string')
              .map((p) => p.text)
              .join('');
            if (chunkText) {
              fullText += chunkText;
              if (onDelta) onDelta(chunkText);
            }
          } catch (_) {}
        }
      }

      const trimmed = fullText.trim();
      if (trimmed) {
        const sources = useSearch ? formatGroundingSources(lastCandidate) : '';
        if (sources && onDelta) onDelta(sources);
        return { text: `${trimmed}${sources}`.trim(), usedWebSearch: useSearch };
      }
    } catch (err) {
      if (abortSignal?.aborted) return { text: null, usedWebSearch: false, aborted: true };
      console.warn(`Gemini stream error on ${model} (search=${useSearch}):`, err.message);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (abortSignal) abortSignal.removeEventListener('abort', onParentAbort);
    }
  }

  return { text: null, usedWebSearch: false };
}

/**
 * Call Gemini Native Image Generation / Outpainting to re-compose any banner image into 16:9 widescreen
 * while strictly keeping 100% of the original subject/text/product content intact and uncropped.
 */
async function callGeminiImageOutpaint({ base64, mime, targetAspectRatio = '16:9', prompt }) {
  const { apiKey } = await getResolvedGeminiApiKey();
  if (!apiKey) {
    return { imageBase64: null, mimeType: null, errorStatus: 503, errorMessage: 'GEMINI_API_KEY is not configured' };
  }

  const imageModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-preview-image-generation'];
  let lastErrorStatus = 0;
  let lastErrorMessage = '';

  for (const model of imageModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const generationConfig = {
        temperature: 0.25,
        responseModalities: ['TEXT', 'IMAGE'],
      };
      if (model.startsWith('gemini-2.5')) {
        generationConfig.imageConfig = {
          aspectRatio: targetAspectRatio,
        };
      }

      const payload = {
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: mime,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig,
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 32000);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p?.inlineData?.data);
        if (imgPart && imgPart.inlineData?.data) {
          return {
            imageBase64: imgPart.inlineData.data,
            mimeType: imgPart.inlineData.mimeType || 'image/png',
            modelUsed: model,
          };
        }
        lastErrorStatus = 502;
        lastErrorMessage = `Model ${model} did not return an image part`;
      } else {
        lastErrorStatus = res.status;
        const errorText = await res.text();
        try {
          const parsedErr = JSON.parse(errorText);
          lastErrorMessage = parsedErr?.error?.message || errorText.slice(0, 180);
        } catch (_) {
          lastErrorMessage = errorText.slice(0, 180);
        }
        console.warn(`Gemini Image Outpaint (${model}) returned status ${res.status}:`, lastErrorMessage);
      }
    } catch (err) {
      lastErrorMessage = err.message || 'Image generation request failed';
      console.warn(`Gemini Image Outpaint error on ${model}:`, err.message);
    }
  }

  return {
    imageBase64: null,
    mimeType: null,
    errorStatus: lastErrorStatus || 502,
    errorMessage: lastErrorMessage,
  };
}

/**
 * Extract structured medicine items [{ name, quantity }] and search terms from a medicine photo or handwritten/printed order slip.
 */
async function extractMedicineItemsFromImage(imageBase64, imageMimeType) {
  const { text } = await callGemini({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: 'Inspect this image (either a single medicine strip/bottle OR a handwritten/printed pharmacy order list). Return ONLY valid JSON (no markdown fences) in this exact format: {"terms":"space separated medicine brand names and generic salts","items":[{"name":"Medicine Name Strength","quantity":1}]}. Include every medicine line visible with its numeric box/strip quantity (default 1).',
          },
          {
            inlineData: {
              mimeType: imageMimeType,
              data: imageBase64,
            },
          },
        ],
      },
    ],
    maxOutputTokens: 350,
    temperature: 0.1,
    enableWebSearch: false,
  });

  if (!text) return { terms: '', items: [] };

  try {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    const items = Array.isArray(parsed?.items)
      ? parsed.items
          .filter((it) => it && typeof it.name === 'string' && it.name.trim())
          .slice(0, 15)
          .map((it) => ({
            name: it.name.trim().slice(0, 120),
            quantity: Math.min(Math.max(parseInt(it.quantity, 10) || 1, 1), 500),
          }))
      : [];
    const terms = String(parsed?.terms || items.map((i) => i.name).join(' ')).replace(/[\r\n]+/g, ' ').trim();
    return { terms, items };
  } catch (_) {
    return { terms: text.replace(/[\r\n]+/g, ' ').trim(), items: [] };
  }
}

/**
 * Resolve extracted slip items against live MySQL Product catalog.
 */
async function resolveSlipItemsFromCatalog(items, isAuthorised) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const tasks = items.map(async (item) => {
    const esc = item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const firstWord = item.name.split(/\s+/)[0] || item.name;
    const escFirst = firstWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      const found = await Product.findOne({
        isActive: { $ne: false },
        $or: [
          { name: { $regex: esc, $options: 'i' } },
          { brand: { $regex: esc, $options: 'i' } },
          { name: { $regex: `^${escFirst}`, $options: 'i' } },
          { composition: { $regex: esc, $options: 'i' } },
        ],
      })
        .sort({ inStock: -1, featured: -1 })
        .select('name brand company manufacturer category form packing composition price mrp inStock stockQuantity scheme minReorderQty unitsPerBox salesGst gstRate hsnCode imageUrl images')
        .lean();

      return {
        requestedName: item.name,
        quantity: item.quantity,
        matchedProduct: found ? sanitizeProductForAI(found, isAuthorised) : null,
      };
    } catch (_) {
      return { requestedName: item.name, quantity: item.quantity, matchedProduct: null };
    }
  });
  return Promise.all(tasks);
}

/**
 * Semantic query expansion via Gemini when multilingual/dialect symptom queries find < 2 catalog products.
 */
async function expandPharmaSearchTermsWithGemini(query) {
  if (!query || query.length < 3) return '';
  const { apiKey } = await getResolvedGeminiApiKey();
  if (!apiKey) return '';
  const { text } = await callGemini({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Translate and map this customer pharmacy query into 3 to 5 concise English generic drug salts, therapeutic terms, or common Indian medicine brand keywords (space-separated only, no punctuation, no explanation). Query: "${query.slice(0, 300)}"`,
          },
        ],
      },
    ],
    maxOutputTokens: 45,
    temperature: 0.1,
    enableWebSearch: false,
  });
  return text ? text.replace(/[,;\r\n]+/g, ' ').trim() : '';
}

/**
 * Log AI query telemetry asynchronously for Admin Analytics.
 */
function logAiQueryAnalytics({ query, detectedLanguage, isPharma, matchedCount, usedFallback, userId }) {
  try {
    AiQueryLog.create({
      query: String(query || '').slice(0, 500),
      detectedLanguage: String(detectedLanguage || 'en').slice(0, 16),
      isPharma: Boolean(isPharma),
      matchedCount: Number(matchedCount || 0),
      usedFallback: Boolean(usedFallback),
      userId: userId ? String(userId) : null,
    }).catch(() => {});
  } catch (_) {}
}

function buildGeminiContents({ history, userQuery, hasImage, cleanMime, cleanImageBase64 }) {
  const contents = [];
  if (Array.isArray(history)) {
    for (const turn of history.slice(-16)) {
      if (!turn || !turn.text || typeof turn.text !== 'string' || !turn.text.trim()) continue;
      const role = turn.role === 'model' ? 'model' : 'user';
      if (contents.length === 0 && role === 'model') continue;
      const last = contents[contents.length - 1];
      if (last && last.role === role) {
        last.parts[0].text = `${last.parts[0].text}\n${turn.text.slice(0, 2000)}`.trim();
      } else {
        contents.push({
          role,
          parts: [{ text: turn.text.slice(0, 4000) }],
        });
      }
    }
  }

  const currentParts = [{ text: userQuery }];
  if (hasImage) {
    currentParts.push({
      inlineData: {
        mimeType: cleanMime,
        data: cleanImageBase64,
      },
    });
  }

  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    const prevText = contents[contents.length - 1].parts[0]?.text || '';
    contents[contents.length - 1].parts = [
      { text: `${prevText}\n${userQuery}`.trim() },
      ...currentParts.slice(1),
    ];
  } else {
    contents.push({ role: 'user', parts: currentParts });
  }

  return contents;
}

/**
 * Persist conversation turn to ChatSession asynchronously (non-blocking).
 */
async function persistChatSession({ sessionId, userId, guestToken = null, userQuery, aiReply, detectedLang, sideEffects = null }) {
  if (!sessionId || typeof sessionId !== 'string' || sessionId.length > 100) return;
  try {
    const cleanSid = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (!cleanSid) return;

    const existing = await ChatSession.findOne({ sessionId: cleanSid });
    const compactProducts = Array.isArray(sideEffects?.suggestedProducts)
      ? sideEffects.suggestedProducts.slice(0, 6)
      : [];
    const newTurns = [
      { role: 'user', text: userQuery.slice(0, 4000), detectedLanguage: detectedLang, timestamp: new Date().toISOString() },
      {
        role: 'model',
        text: aiReply.slice(0, 8000),
        detectedLanguage: detectedLang || 'auto',
        timestamp: new Date().toISOString(),
        suggestedProducts: compactProducts,
        orderSummaries: Array.isArray(sideEffects?.orderSummaries) ? sideEffects.orderSummaries.slice(0, 5) : [],
        ledgerSummary: sideEffects?.ledgerSummary || null,
      },
    ];

    if (!existing) {
      await ChatSession.create({
        sessionId: cleanSid,
        userId: userId ? String(userId) : null,
        guestToken: userId ? null : (guestToken || crypto.randomBytes(24).toString('hex')),
        language: detectedLang || 'auto',
        title: userQuery.slice(0, 80),
        messages: newTurns,
        lastActiveAt: new Date().toISOString(),
      });
    } else {
      // Never bind userId onto an existing unowned guest session, and never mix owners
      if (existing.userId) {
        if (!userId || String(existing.userId) !== String(userId)) {
          return;
        }
      } else {
        if (userId) {
          return;
        }
        if (!existing.guestToken || !timingSafeTokenMatch(existing.guestToken, guestToken)) {
          return;
        }
      }
      const prevMsgs = Array.isArray(existing.messages) ? existing.messages : [];
      existing.messages = [...prevMsgs, ...newTurns].slice(-40);
      existing.lastActiveAt = new Date().toISOString();
      await existing.save();
    }
  } catch (err) {
    console.warn('ChatSession persistence notice:', err.message);
  }
}

function parseAndValidateChatRequest(req) {
  if (!checkRateLimit(req)) {
    return {
      errorStatus: 429,
      errorPayload: {
        success: false,
        message: 'Too many requests. Please wait a moment before sending another message.',
        reply: 'You are sending messages too quickly. Please wait a few seconds and try again.',
        suggestedProducts: [],
        orderSummaries: [],
        ledgerSummary: null,
        followUpSuggestions: [],
      },
    };
  }

  const {
    message = '',
    history = [],
    language = 'auto',
    preferredScript = 'auto',
    imageBase64 = '',
    imageMimeType = '',
    sessionId = '',
    pageContext = null,
  } = req.body || {};

  const allowedScripts = new Set(['en', 'gu', 'hi', 'auto']);
  const safePreferredScript = allowedScripts.has(String(preferredScript || '').toLowerCase())
    ? String(preferredScript).toLowerCase()
    : 'auto';

  const cleanImageBase64 =
    typeof imageBase64 === 'string'
      ? imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim()
      : '';
  const cleanMime =
    (imageMimeType || 'image/jpeg').toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : (imageMimeType || '').toLowerCase();

  const hasImage = Boolean(cleanImageBase64);
  if (hasImage) {
    if (!ALLOWED_IMAGE_MIMES.has(cleanMime)) {
      return {
        errorStatus: 400,
        errorPayload: {
          success: false,
          message: 'Unsupported image format. Please upload JPG, PNG, or WEBP.',
        },
      };
    }
    if (cleanImageBase64.length > MAX_IMAGE_BASE64_LEN) {
      return {
        errorStatus: 400,
        errorPayload: {
          success: false,
          message: 'Image size is too large. Please upload a photo under 4 MB.',
        },
      };
    }
  }

  const rawMessage = typeof message === 'string' ? message.trim() : '';
  if (!rawMessage && !hasImage) {
    return {
      errorStatus: 400,
      errorPayload: { success: false, message: 'Message or image is required' },
    };
  }
  if (rawMessage.length > MAX_MESSAGE_LEN) {
    return {
      errorStatus: 400,
      errorPayload: {
        success: false,
        message: `Message is too long. Please keep messages under ${MAX_MESSAGE_LEN} characters.`,
      },
    };
  }

  const safePageContext =
    pageContext && typeof pageContext === 'object'
      ? {
          pathname: typeof pageContext.pathname === 'string' ? pageContext.pathname.slice(0, 150) : '/',
          productId: typeof pageContext.productId === 'string' ? pageContext.productId.slice(0, 64) : '',
        }
      : null;

  return {
    params: {
      rawMessage,
      userQuery: rawMessage || 'Identify this photograph and provide relevant information.',
      history,
      language,
      preferredScript: safePreferredScript,
      cleanImageBase64,
      cleanMime,
      hasImage,
      sessionId,
      pageContext: safePageContext,
    },
  };
}

function mergeSideEffects(target, next) {
  if (!next) return;
  if (Array.isArray(next.suggestedProducts) && next.suggestedProducts.length > 0) {
    const seen = new Set(target.suggestedProducts.map((p) => String(p._id || p.name)));
    for (const p of next.suggestedProducts) {
      const key = String(p._id || p.name);
      if (!seen.has(key)) {
        seen.add(key);
        target.suggestedProducts.push(p);
      }
    }
  }
  if (Array.isArray(next.cartActions) && next.cartActions.length > 0) {
    target.cartActions.push(...next.cartActions);
  }
  if (Array.isArray(next.orderSummaries) && next.orderSummaries.length > 0) {
    target.orderSummaries = next.orderSummaries;
  }
  if (next.ledgerSummary) {
    target.ledgerSummary = next.ledgerSummary;
  }
}

async function streamTextInChunks(text, onDelta, abortSignal) {
  if (!text || !onDelta) return;
  const words = text.split(/(\s+)/);
  const chunkSize = 4;
  for (let i = 0; i < words.length; i += chunkSize) {
    if (abortSignal?.aborted) break;
    onDelta(words.slice(i, i + chunkSize).join(''));
    await new Promise((r) => setTimeout(r, 14));
  }
}

function writeSSE(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Core AI orchestrator shared by /api/ai/chat and /api/ai/chat-stream.
 */
async function runAgentOrchestrator({ req, params, onStatus = null, onDelta = null, abortSignal = null }) {
  const { rawMessage, userQuery, history, preferredScript = 'auto', cleanImageBase64, cleanMime, hasImage, sessionId, pageContext } = params;
  const isAuthorised = isUserAuthorisedForWholesale(req.user);
  const clientIp = getClientIp(req);
  const reqGuestToken =
    typeof req.headers['x-chat-session-token'] === 'string'
      ? req.headers['x-chat-session-token'].trim().slice(0, 128)
      : '';
  const guestSessionToken = !req.user?._id && sessionId
    ? reqGuestToken || crypto.randomBytes(24).toString('hex')
    : null;
  // Pre-warm live catalog vocabulary & settings so product names are always recognized
  await Promise.all([getCatalogVocabulary(), getLiveSettings()]);
  const detectedLang = detectLanguage(userQuery, params.language);
  const intent = detectIntent(userQuery);
  const accountIntent = detectAccountOrCartQuery(userQuery);
  const isCallbackIntent = /\b(call\s*back|callback|request quote|contact me|call me)\b/i.test(userQuery);
  const needsAgentTools =
    accountIntent.isAny ||
    isCallbackIntent ||
    (Boolean(req.user) && !hasImage && !intent.isGreeting && !intent.isSmallTalk);
  const { apiKey: resolvedGeminiKey } = await getResolvedGeminiApiKey();
  const hasApiKey = Boolean(resolvedGeminiKey);
  const isPromptInjection = detectPromptInjection(userQuery);
  const isPharma = hasImage || needsAgentTools || isPharmaDomainQuery(userQuery, history) || Boolean(pageContext?.productId);

  if (onStatus) {
    if (accountIntent.isOrderQuery) onStatus('checking_orders', 'Checking your live orders...');
    else if (accountIntent.isLedgerQuery) onStatus('checking_ledger', 'Checking your ledger balance...');
    else if (accountIntent.isCartAction) onStatus('updating_cart', 'Finding product for your cart...');
    else if (hasImage) onStatus('scanning_image', 'Scanning medicine photo / order list...');
    else if (isPharma) onStatus('searching', 'Searching live pharma catalog...');
    else onStatus('thinking', 'Thinking...');
  }

  let catalogData = {
    products: [],
    viewingProduct: null,
    companies: [],
    bulletins: [],
    catalogStats: { totalProducts: 0, inStockProducts: 0, schemeProducts: 0, totalCompanies: 0, forms: [], categories: [] },
    searchNotes: [],
    usedHistoryContext: false,
    keywords: [],
    matchedIllnesses: [],
    knowledgeDocs: [],
    liveContact: null,
    responseLanguage: 'auto',
    customInstructions: '',
  };

  let slipItems = [];

  if (!isPromptInjection && (isPharma || intent.isGreeting || intent.isSimpleExplainQuery || intent.isFollowUpMore)) {
    let effectiveSearchQuery = userQuery;
    if (hasImage && hasApiKey) {
      const extracted = await extractMedicineItemsFromImage(cleanImageBase64, cleanMime);
      if (extracted.terms) {
        effectiveSearchQuery = `${rawMessage} ${extracted.terms}`.trim();
      }
      if (extracted.items.length > 0) {
        slipItems = await resolveSlipItemsFromCatalog(extracted.items, isAuthorised);
      }
    }

    catalogData = await searchCatalogAndContext({
      query: effectiveSearchQuery,
      history,
      isAuthorised,
      pageContext,
    });

    const isPureBusiness =
      (intent.isCompanyInfoQuery ||
        intent.isSupplierQuery ||
        intent.isPartnerQuery ||
        intent.isCareerQuery ||
        intent.isContactQuery ||
        intent.isHoursQuery ||
        intent.isManufacturingQuery) &&
      !intent.isCatalogueQuery &&
      !intent.isIllnessQuery;

    if (
      hasApiKey &&
      !hasImage &&
      !isPureBusiness &&
      !intent.isGreeting &&
      !intent.isSmallTalk &&
      !needsAgentTools &&
      catalogData.products.length < 2
    ) {
      const expandedTerms = await expandPharmaSearchTermsWithGemini(userQuery);
      if (expandedTerms) {
        const semanticData = await searchCatalogAndContext({
          query: expandedTerms,
          history,
          isAuthorised,
          pageContext,
        });
        if (semanticData.products.length > 0) {
          catalogData.products = semanticData.products;
          catalogData.searchNotes = [
            ...(catalogData.searchNotes || []),
            `Semantic match: ${expandedTerms}`,
          ];
        }
      }
    }
  } else {
    const liveSettings = await getLiveSettings();
    catalogData.liveContact = liveSettings.contact;
    catalogData.responseLanguage = liveSettings.responseLanguage;
    catalogData.customInstructions = liveSettings.customInstructions;
  }

  const matchedSlipProducts = slipItems.map((s) => s.matchedProduct).filter(Boolean);

  const sideEffects = {
    suggestedProducts:
      isPharma && !isPromptInjection
        ? (matchedSlipProducts.length > 0 ? matchedSlipProducts : catalogData.products).slice(0, 6)
        : [],
    cartActions: [],
    orderSummaries: [],
    ledgerSummary: null,
    slipItems: !isPromptInjection ? slipItems : [],
  };

  let aiReply = null;
  let usedWebSearch = false;

  if (hasApiKey && !isPromptInjection && !intent.isUnverifiedCredentialQuery) {
    let systemInstruction = buildSystemInstruction({
      isAuthorised,
      user: req.user,
      catalogData,
      hasImage,
      isPharma,
      webSearchEnabled: !isPharma,
      responseLanguage: catalogData.responseLanguage || 'auto',
      detectedLanguage: detectedLang,
      preferredScript,
      pageContext,
    });

    if (slipItems.length > 0) {
      systemInstruction += `\n\n## UPLOADED SLIP / IMAGE MATCHED ITEMS\n${JSON.stringify(
        slipItems.map((s) => ({
          requestedName: s.requestedName,
          requestedQty: s.quantity,
          matched: s.matchedProduct
            ? { name: s.matchedProduct.name, inStock: s.matchedProduct.inStock, mrp: s.matchedProduct.mrp, price: s.matchedProduct.price }
            : null,
        }))
      )}`;
    }

    if (needsAgentTools) {
      systemInstruction += `\n\n## 5. LIVE ACCOUNT & CART TOOLS\nYou have access to live Niyansh Pharma tools: \`get_my_orders\`, \`get_my_ledger\`, \`add_to_cart_intent\`, \`search_catalog\`, and \`create_callback_enquiry\`. Always call the appropriate tool when the user asks about their orders, dispatch/tracking, ledger/balance, adding items to cart, or requesting a callback. Never invent order numbers, ledger balances, or cart confirmations without tool output.`;
    }

    const contents = buildGeminiContents({
      history,
      userQuery,
      hasImage,
      cleanMime,
      cleanImageBase64,
    });

    if (needsAgentTools) {
      if (onStatus) onStatus('running_tools', 'Accessing live account & catalog tools...');
      let workingContents = [...contents];

      for (let round = 0; round < 2; round++) {
        const toolTurn = await callGemini({
          contents: workingContents,
          systemInstruction,
          maxOutputTokens: 1024,
          temperature: 0.2,
          enableWebSearch: false,
          functionDeclarations: GEMINI_FUNCTION_DECLARATIONS,
        });

        if (toolTurn.functionCalls && toolTurn.functionCalls.length > 0) {
          workingContents.push({ role: 'model', parts: toolTurn.rawParts });
          const responseParts = [];

          for (const fc of toolTurn.functionCalls) {
            const executed = await executeAgentTool({
              name: fc.name,
              args: fc.args || {},
              user: req.user || null,
              isAuthorised,
              history,
              clientIp,
            });
            mergeSideEffects(sideEffects, executed.sideEffects);
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: executed.result,
              },
            });
          }
          workingContents.push({ role: 'user', parts: responseParts });
        } else {
          if (toolTurn.text) {
            aiReply = toolTurn.text;
          }
          break;
        }
      }

      if (!aiReply && workingContents.length > contents.length) {
        if (onStatus) onStatus('streaming', 'Writing response...');
        if (onDelta) {
          const streamed = await streamGemini({
            contents: workingContents,
            systemInstruction,
            maxOutputTokens: 2048,
            temperature: 0.25,
            enableWebSearch: false,
            onDelta,
            abortSignal,
          });
          aiReply = streamed.text;
        } else {
          const finalTurn = await callGemini({
            contents: workingContents,
            systemInstruction,
            maxOutputTokens: 2048,
            temperature: 0.25,
            enableWebSearch: false,
          });
          aiReply = finalTurn.text;
        }
      } else if (aiReply && onDelta) {
        await streamTextInChunks(aiReply, onDelta, abortSignal);
      }
    } else if (onDelta) {
      if (onStatus) onStatus('streaming', 'Writing response...');
      const streamed = await streamGemini({
        contents,
        systemInstruction,
        maxOutputTokens: 2048,
        temperature: isPharma ? 0.25 : 0.5,
        enableWebSearch: !isPharma && !hasImage,
        onDelta,
        abortSignal,
      });
      aiReply = streamed.text;
      usedWebSearch = streamed.usedWebSearch;
    } else {
      const geminiResult = await callGemini({
        contents,
        systemInstruction,
        maxOutputTokens: 2048,
        temperature: isPharma ? 0.25 : 0.5,
        enableWebSearch: !isPharma && !hasImage,
      });
      aiReply = geminiResult.text;
      usedWebSearch = geminiResult.usedWebSearch;
    }
  }

  if (!aiReply && !isPromptInjection && accountIntent.isAny) {
    let toolOutput = null;
    if (accountIntent.isOrderQuery) {
      toolOutput = await executeAgentTool({ name: 'get_my_orders', args: {}, user: req.user || null, isAuthorised, history, clientIp });
    } else if (accountIntent.isLedgerQuery) {
      toolOutput = await executeAgentTool({ name: 'get_my_ledger', args: {}, user: req.user || null, isAuthorised, history, clientIp });
    } else if (accountIntent.isCartAction) {
      const parsedCart = parseCartRequestText(userQuery);
      toolOutput = await executeAgentTool({ name: 'add_to_cart_intent', args: parsedCart, user: req.user || null, isAuthorised, history, clientIp });
    }
    if (toolOutput) {
      mergeSideEffects(sideEffects, toolOutput.sideEffects);
      aiReply = formatDeterministicToolReply({ accountIntent, toolOutput, isAuthorised, detectedLang });
      if (aiReply && onDelta) {
        await streamTextInChunks(aiReply, onDelta, abortSignal);
      }
    }
  }

  const fallbackResult = await generateSmartFallbackReply({
    query: userQuery,
    intent,
    isAuthorised,
    catalogData,
    fuzzyNotes: catalogData.searchNotes,
    hasImage,
    history,
    detectedLang,
  });

  let usedFallback = false;
  if (!aiReply) {
    usedFallback = true;
    if (
      !isPromptInjection &&
      !isPharma &&
      !hasImage &&
      !intent.isGreeting &&
      !intent.isSmallTalk &&
      !intent.isPrescribingAdvice &&
      !intent.isUnverifiedCredentialQuery &&
      !trySafeMathExpression(userQuery)
    ) {
      const wiki = await lookupPublicKnowledge(userQuery);
      if (wiki && wiki.extract) {
        aiReply = `### ${wiki.title}\n${wiki.extract}\n\n**Source:** ${wiki.url}`;
        usedWebSearch = true;
      }
    }
    if (!aiReply) {
      aiReply = fallbackResult.reply;
    }
    if (aiReply && onDelta) {
      await streamTextInChunks(aiReply, onDelta, abortSignal);
    }
  }

  persistChatSession({
    sessionId,
    userId: req.user?._id || null,
    guestToken: guestSessionToken,
    userQuery,
    aiReply,
    detectedLang,
    sideEffects,
  });

  if (!isPromptInjection && !intent.isGreeting && !intent.isSmallTalk) {
    logAiQueryAnalytics({
      query: userQuery,
      detectedLanguage: detectedLang,
      isPharma,
      matchedCount: sideEffects.suggestedProducts.length,
      usedFallback,
      userId: req.user?._id || null,
    });
  }

  return {
    success: true,
    assistantName: 'Niyanshu',
    reply: aiReply,
    suggestedProducts: isPharma && !isPromptInjection ? sideEffects.suggestedProducts.slice(0, 6) : [],
    cartActions: !isPromptInjection ? sideEffects.cartActions : [],
    orderSummaries: !isPromptInjection ? sideEffects.orderSummaries : [],
    ledgerSummary: !isPromptInjection ? sideEffects.ledgerSummary : null,
    slipItems: !isPromptInjection ? sideEffects.slipItems : [],
    followUpSuggestions: fallbackResult.followUpSuggestions || [],
    isAuthorised,
    isPharma,
    usedWebSearch,
    detectedLanguage: detectedLang,
    responseLanguage: catalogData.responseLanguage || 'auto',
    hasApiKey,
    ...(guestSessionToken ? { sessionToken: guestSessionToken } : {}),
  };
}

// @desc    Chat with Niyanshu (Standard JSON response + Agent Tools)
// @route   POST /api/ai/chat
// @access  Public (Wholesale PTR, orders & ledger unlocked for authorised users)
router.post('/chat', optionalProtect, async (req, res) => {
  try {
    const parsed = parseAndValidateChatRequest(req);
    if (parsed.errorStatus) {
      if (parsed.errorStatus === 429) res.setHeader('Retry-After', '5');
      return res.status(parsed.errorStatus).json(parsed.errorPayload);
    }

    const result = await runAgentOrchestrator({ req, params: parsed.params });
    return res.json(result);
  } catch (error) {
    console.error('AI chat endpoint error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process AI chat request',
      reply: 'Sorry, I encountered a temporary error while processing your request. Please try again in a moment.',
      suggestedProducts: [],
      followUpSuggestions: [],
    });
  }
});

// @desc    Streaming SSE Chat with Niyanshu (Real-time tokens + Agent Tools)
// @route   POST /api/ai/chat-stream
// @access  Public (Wholesale PTR, orders & ledger unlocked for authorised users)
router.post('/chat-stream', optionalProtect, async (req, res) => {
  let parsed;
  try {
    parsed = parseAndValidateChatRequest(req);
  } catch (err) {
    console.error('AI chat-stream validation error:', err);
    return res.status(400).json({
      success: false,
      message: 'Invalid chat request payload.',
      reply: 'Invalid chat request. Please try again.',
      suggestedProducts: [],
      orderSummaries: [],
      ledgerSummary: null,
      followUpSuggestions: [],
    });
  }
  if (parsed.errorStatus) {
    if (parsed.errorStatus === 429) res.setHeader('Retry-After', '5');
    return res.status(parsed.errorStatus).json(parsed.errorPayload);
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const result = await runAgentOrchestrator({
      req,
      params: parsed.params,
      abortSignal: abortController.signal,
      onStatus: (step, label) => writeSSE(res, 'status', { step, label }),
      onDelta: (chunk) => writeSSE(res, 'delta', { text: chunk }),
    });

    if (!abortController.signal.aborted) {
      writeSSE(res, 'done', result);
    }
  } catch (error) {
    console.error('AI chat-stream error:', error);
    if (!abortController.signal.aborted) {
      writeSSE(res, 'error', {
        message: 'I encountered a temporary error while processing your request. Please try again.',
      });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// @desc    Retrieve saved conversation sessions for logged-in user across devices
// @route   GET /api/ai/history/my-sessions
// @access  Public (returns empty list if guest)
router.get('/history/my-sessions', optionalProtect, async (req, res) => {
  try {
    if (!req.user?._id) {
      return res.json({ success: true, sessions: [] });
    }
    const sessions = await ChatSession.find({ userId: String(req.user._id) })
      .sort({ lastActiveAt: -1 })
      .limit(15)
      .lean();

    const formatted = (sessions || []).map((s) => ({
      id: s.sessionId,
      title: s.title || 'Conversation',
      updatedAt: s.lastActiveAt || s.updatedAt,
      messages: (Array.isArray(s.messages) ? s.messages : []).map((m, idx) => ({
        id: `${s.sessionId}_${idx}`,
        sender: m.role === 'user' ? 'user' : 'assistant',
        text: m.text,
        timestamp: m.timestamp || s.lastActiveAt || s.updatedAt,
        suggestedProducts: Array.isArray(m.suggestedProducts) ? m.suggestedProducts : [],
        orderSummaries: Array.isArray(m.orderSummaries) ? m.orderSummaries : [],
        ledgerSummary: m.ledgerSummary || null,
        followUpSuggestions: [],
      })),
    }));

    return res.json({ success: true, sessions: formatted });
  } catch (err) {
    return res.json({ success: true, sessions: [] });
  }
});

// @desc    Retrieve saved conversation history for a session
// @route   GET /api/ai/history/:sessionId
// @access  Scoped (requires ownership if session belongs to a user)
router.get('/history/:sessionId', optionalProtect, async (req, res) => {
  try {
    const cleanSid = String(req.params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (!cleanSid) return res.json({ success: true, messages: [] });
    const session = await ChatSession.findOne({ sessionId: cleanSid }).lean();
    if (!session) return res.json({ success: true, messages: [] });
    const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin');
    if (session.userId) {
      const isOwner = req.user && String(session.userId) === String(req.user._id);
      if (!isOwner && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Not authorised to view this chat session' });
      }
    } else if (!isAdmin) {
      const providedToken =
        typeof req.headers['x-chat-session-token'] === 'string'
          ? req.headers['x-chat-session-token'].trim()
          : '';
      if (!session.guestToken || !timingSafeTokenMatch(session.guestToken, providedToken)) {
        return res.status(403).json({ success: false, message: 'Not authorised to view this chat session' });
      }
    }
    return res.json({
      success: true,
      messages: session.messages || [],
      title: session.title || 'Conversation',
    });
  } catch (err) {
    return res.json({ success: true, messages: [] });
  }
});

// @desc    Clear saved conversation history for a session
// @route   DELETE /api/ai/history/:sessionId
// @access  Scoped (requires ownership if session belongs to a user)
router.delete('/history/:sessionId', optionalProtect, async (req, res) => {
  try {
    const cleanSid = String(req.params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (cleanSid) {
      const session = await ChatSession.findOne({ sessionId: cleanSid }).lean();
      if (!session) {
        return res.json({ success: true });
      }
      const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin');
      if (session.userId) {
        const isOwner = req.user && String(session.userId) === String(req.user._id);
        if (!isOwner && !isAdmin) {
          return res.status(403).json({ success: false, message: 'Not authorised to delete this chat session' });
        }
      } else if (!isAdmin) {
        const providedToken =
          typeof req.headers['x-chat-session-token'] === 'string'
            ? req.headers['x-chat-session-token'].trim()
            : '';
        if (!session.guestToken || !timingSafeTokenMatch(session.guestToken, providedToken)) {
          return res.status(403).json({ success: false, message: 'Not authorised to delete this chat session' });
        }
      }
      await ChatSession.deleteOne({ sessionId: cleanSid });
    }
    return res.json({ success: true });
  } catch (err) {
    return res.json({ success: false });
  }
});

// @desc    Extract structured Hero Slider copy & match catalog product from an uploaded banner image
// @route   POST /api/ai/extract-hero-slide
// @access  Admin / SuperAdmin
function inferMimeFromPath(filePath, fallback = 'image/jpeg') {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  return fallback;
}

function isBlockedIpAddress(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return true;
  if (ip.startsWith('::ffff:')) {
    return isBlockedIpAddress(ip.slice(7));
  }
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (family === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (/^(fc|fd)/i.test(ip)) return true; // ULA private
    if (/^fe[89ab]/i.test(ip)) return true; // link-local
    if (/^ff/i.test(ip)) return true; // multicast
    return false;
  }
  return true;
}

async function assertSafeExternalImageUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid image URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP(S) image URLs are allowed.');
  }
  const hostname = String(parsed.hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Blocked unsafe image host.');
  }
  if (net.isIP(hostname)) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error('Blocked private or loopback image IP.');
    }
    return parsed.toString();
  }
  const resolved = await dns.lookup(hostname, { all: true });
  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error('Could not resolve image host.');
  }
  for (const entry of resolved) {
    if (isBlockedIpAddress(entry.address)) {
      throw new Error('Image host resolved to a blocked private or loopback IP.');
    }
  }
  return parsed.toString();
}

async function resolveBannerImageInput({ imageBase64, imageMimeType, imageUrl }) {
  if (typeof imageBase64 === 'string' && imageBase64.trim().length > 0) {
    const trimmed = imageBase64.trim();
    const dataMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/i.exec(trimmed);
    const rawMime = (dataMatch ? dataMatch[1] : (imageMimeType || 'image/jpeg')).toLowerCase();
    const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const base64 = (dataMatch ? dataMatch[2] : trimmed).trim();
    return { base64, mime };
  }

  if (typeof imageUrl === 'string' && imageUrl.trim().length > 0) {
    const src = imageUrl.trim().replace(/#npwm$/i, '');
    const dataMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/i.exec(src);
    if (dataMatch) {
      const mime = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
      return { base64: dataMatch[2].replace(/#.*$/, '').trim(), mime };
    }

    if (/^https?:\/\//i.test(src)) {
      const safeUrl = await assertSafeExternalImageUrl(src);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(safeUrl, { signal: controller.signal, redirect: 'manual' });
        if (res.status >= 300 && res.status < 400) {
          throw new Error('Image URL redirects are not allowed.');
        }
        if (!res.ok) {
          throw new Error(`Could not fetch image URL (HTTP ${res.status})`);
        }
        const contentLen = Number(res.headers.get('content-length') || 0);
        if (contentLen > 8 * 1024 * 1024) {
          throw new Error('Image URL exceeds maximum allowed size (8 MB).');
        }
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength > 8 * 1024 * 1024) {
          throw new Error('Image URL exceeds maximum allowed size (8 MB).');
        }
        const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const mime = ALLOWED_IMAGE_MIMES.has(ct) ? (ct === 'image/jpg' ? 'image/jpeg' : ct) : inferMimeFromPath(src);
        return { base64: Buffer.from(arrBuf).toString('base64'), mime };
      } finally {
        clearTimeout(timeoutId);
      }
    }

    // Local relative path under frontend/public, frontend/dist, or backend/uploads
    const cleanRel = src.split('?')[0].replace(/^\/+/, '');
    const allowedRoots = [
      path.resolve(__dirname, '../../frontend/public'),
      path.resolve(__dirname, '../../frontend/dist'),
      path.resolve(__dirname, '../uploads'),
    ];
    for (const root of allowedRoots) {
      const candidate = path.resolve(root, cleanRel.replace(/^uploads\//, ''));
      const candidateDirect = path.resolve(root, cleanRel);
      for (const filePath of [candidateDirect, candidate]) {
        if (filePath.startsWith(root + path.sep) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const buf = fs.readFileSync(filePath);
          return { base64: buf.toString('base64'), mime: inferMimeFromPath(filePath) };
        }
      }
    }
  }

  return { base64: '', mime: '' };
}

function escapeRegexChars(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function findBestCatalogProductMatch(productName, composition) {
  try {
    const cleanName = String(productName || '').trim();
    const cleanComp = String(composition || '').trim();
    if (!cleanName && !cleanComp) return null;

    // 1. Try exact/partial match on product name tokens (ignoring generic dosage words)
    const nameTokens = cleanName
      .split(/[\s,/()-]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !/^(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syrup|inj|injection|mg|ml|ip|usp|bp)$/i.test(t));

    if (nameTokens.length > 0) {
      const primaryToken = nameTokens[0];
      const candidates = await Product.find({
        isActive: { $ne: false },
        $or: [
          { name: { $regex: escapeRegexChars(primaryToken), $options: 'i' } },
          { brand: { $regex: escapeRegexChars(primaryToken), $options: 'i' } },
        ],
      })
        .select('_id name brand company category sku price mrp inStock packing composition')
        .limit(12)
        .lean();

      if (candidates.length > 0) {
        const lowerFull = cleanName.toLowerCase();
        const ranked = candidates
          .map((item) => {
            const hay = `${item.name || ''} ${item.brand || ''} ${item.composition || ''}`.toLowerCase();
            let score = 0;
            if ((item.name || '').toLowerCase() === lowerFull) score += 100;
            if ((item.name || '').toLowerCase().includes(nameTokens[0].toLowerCase())) score += 40;
            for (const tok of nameTokens.slice(1)) {
              if (hay.includes(tok.toLowerCase())) score += 20;
            }
            if (cleanComp && item.composition && item.composition.toLowerCase().includes(cleanComp.split(/\s+/)[0].toLowerCase())) {
              score += 15;
            }
            return { item, score };
          })
          .sort((a, b) => b.score - a.score);

        if (ranked[0] && ranked[0].score >= 30) {
          return ranked[0].item;
        }
      }
    }
  } catch (err) {
    console.warn('Catalog match notice:', err.message);
  }
  return null;
}

router.post('/extract-hero-slide', protect, adminOnly, async (req, res) => {
  try {
    const { apiKey } = await getResolvedGeminiApiKey();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        code: 'MISSING_API_KEY',
        message: 'GEMINI_API_KEY is not configured on the live backend yet. Save your Gemini API key below or enter slide fields manually.',
      });
    }

    const { base64, mime } = await resolveBannerImageInput(req.body || {});
    if (!base64) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid image file or image URL to extract content.',
      });
    }

    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported image format. Please use JPG, PNG, or WEBP.',
      });
    }

    if (base64.length > MAX_IMAGE_BASE64_LEN) {
      return res.status(400).json({
        success: false,
        message: 'Image exceeds 4.5MB limit for extraction.',
      });
    }

    const extractionPrompt = [
      'You are reading a promotional pharmaceutical banner for Niyansh Pharma (a B2B wholesale medicine distributor in Rajkot, Gujarat).',
      'Inspect EVERY visible text element in this banner image carefully (badges, brand name, salt composition, key benefits, MRP / offer / scheme, tagline).',
      'Return strictly valid JSON with these keys:',
      '{',
      '  "badge": "Short 2-4 word pill badge e.g. NEWLY LAUNCHED, B2B TRADE SCHEME, CARDIAC CARE, or FEATURED FORMULATION (max 40 chars)",',
      '  "title": "Concise impactful website hero headline featuring the brand/product and key formulation (4 to 10 words, max 85 chars)",',
      '  "subtitle": "Clear 1-2 line summary combining full salt composition, strength, and key clinical/wholesale benefits shown on banner (max 210 chars)",',
      '  "productName": "Exact medicine / brand name e.g. Levniya-500 Tablets or Vilniya-M Tablets (empty string if general company banner)",',
      '  "composition": "Exact salt composition & strength if shown e.g. Levetiracetam Tablets I.P. 500 mg (empty string if not shown)",',
      '  "mrpLabel": "Exact MRP or pricing text if shown e.g. MRP ₹139.60 (empty string if not shown)",',
      '  "schemeTag": "Launch or trade offer pill if shown e.g. Newly Launched or 10+1 Bonus Scheme (empty string if not shown)",',
      '  "highlights": ["Up to 3 or 4 concise key benefit / feature bullets extracted from the poster, each max 45 chars"],',
      '  "ctaText": "Short 2-3 word button label e.g. Order Levniya-500 or Explore Formulation"',
      '}',
      'Rules: Do NOT invent phone numbers, fake prices, or facts not visible in the image. Keep copy professional, clinical, and clear.',
    ].join('\n');

    const { text, modelUsed, errorStatus, errorMessage } = await callGemini({
      contents: [
        {
          role: 'user',
          parts: [
            { text: extractionPrompt },
            { inlineData: { mimeType: mime, data: base64 } },
          ],
        },
      ],
      maxOutputTokens: 1400,
      temperature: 0.15,
      enableWebSearch: false,
      responseMimeType: 'application/json',
    });

    if (!text) {
      const reasonHint = errorMessage ? ` (${errorMessage})` : '';
      return res.status(errorStatus === 401 || errorStatus === 403 ? 403 : 502).json({
        success: false,
        code: errorStatus === 401 || errorStatus === 403 ? 'INVALID_API_KEY' : 'VISION_FAILED',
        message: `AI Vision could not extract text from this image${reasonHint}. You can update your Gemini API key or enter details manually.`,
      });
    }

    let parsed = {};
    try {
      const cleanedJson = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      try {
        parsed = JSON.parse(cleanedJson);
      } catch (_) {
        const jsonSlice = cleanedJson.match(/\{[\s\S]*\}/);
        if (!jsonSlice) throw new Error('No JSON object found');
        parsed = JSON.parse(jsonSlice[0]);
      }
    } catch (parseErr) {
      return res.status(502).json({
        success: false,
        message: 'Could not parse structured slide content from AI response.',
      });
    }

    const productName = typeof parsed.productName === 'string' ? parsed.productName.trim().slice(0, 100) : '';
    const composition = typeof parsed.composition === 'string' ? parsed.composition.trim().slice(0, 180) : '';
    const badge = (typeof parsed.badge === 'string' ? parsed.badge.trim() : '').slice(0, 80) || 'FEATURED PROMO';
    const title = (typeof parsed.title === 'string' ? parsed.title.trim() : '').slice(0, 140);
    const subtitle = (typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '').slice(0, 280);
    const mrpLabel = (typeof parsed.mrpLabel === 'string' ? parsed.mrpLabel.trim() : '').slice(0, 60);
    const schemeTag = (typeof parsed.schemeTag === 'string' ? parsed.schemeTag.trim() : '').slice(0, 60);
    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.map((h) => String(h || '').trim().slice(0, 55)).filter(Boolean).slice(0, 4)
      : [];

    const matchedProduct = productName
      ? await findBestCatalogProductMatch(productName, composition)
      : null;

    const combinedBannerCopy = `${badge} ${title} ${subtitle} ${schemeTag}`.toLowerCase();
    const isCareerBanner = /\b(recruit|recruitment|hiring|vacancy|vacancies|job|jobs|career|careers|biodata|cv)\b/i.test(combinedBannerCopy);
    const isPartnerBanner = /\b(distributor|distributorship|franchise|pcd|partner|supplier)\b/i.test(combinedBannerCopy);
    const isSchemeBanner = /\b(scheme|bonus|free|10\+1|15\+2|discount|deal)\b/i.test(combinedBannerCopy);

    const ctaText =
      (typeof parsed.ctaText === 'string' ? parsed.ctaText.trim().slice(0, 50) : '') ||
      (isCareerBanner ? 'Apply Now' : productName ? `Explore ${productName.split(/\s+/)[0]}` : 'Explore Products');

    let ctaLink = '/products';
    if (matchedProduct) {
      ctaLink = `/products/${matchedProduct._id}`;
    } else if (productName) {
      ctaLink = `/products?search=${encodeURIComponent(productName.split(/\s+/)[0])}`;
    } else if (isCareerBanner) {
      ctaLink = '/career';
    } else if (isPartnerBanner) {
      ctaLink = '/partner';
    } else if (isSchemeBanner) {
      ctaLink = '/quick-order';
    }

    return res.json({
      success: true,
      modelUsed: modelUsed || 'gemini-vision',
      isCatalogMatch: Boolean(matchedProduct),
      matchedProduct: matchedProduct || null,
      extracted: {
        badge,
        title,
        subtitle,
        productName,
        composition,
        mrpLabel,
        schemeTag,
        highlights,
        ctaText,
        ctaLink,
        linkedProductId: matchedProduct ? String(matchedProduct._id) : '',
        linkedProductName: matchedProduct ? matchedProduct.name : '',
        aiExtracted: true,
      },
    });
  } catch (err) {
    console.error('Hero slide extraction error:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Failed to analyze promotional banner image.',
    });
  }
});

// @desc    Outpaint / regenerate any uploaded image to exact 16:9 Home Hero Box dimensions without altering or cropping inner content
// @route   POST /api/ai/outpaint-hero-slide
// @access  Admin / SuperAdmin
router.post('/outpaint-hero-slide', protect, adminOnly, async (req, res) => {
  try {
    const { apiKey } = await getResolvedGeminiApiKey();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        fallbackAllowed: true,
        code: 'MISSING_API_KEY',
        message: 'GEMINI_API_KEY is not configured; using seamless studio canvas fit instead.',
      });
    }

    const { base64, mime } = await resolveBannerImageInput(req.body || {});
    if (!base64) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid image to extend to 16:9 hero box.',
      });
    }

    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported image format. Please use JPG, PNG, or WEBP.',
      });
    }

    if (base64.length > MAX_IMAGE_BASE64_LEN) {
      return res.status(400).json({
        success: false,
        message: 'Image exceeds 4.5MB limit for AI regeneration.',
      });
    }

    const outpaintPrompt = [
      'Regenerate and expand this exact pharmaceutical poster into a full, seamless 16:9 widescreen hero banner.',
      'STRICT CONTENT & LAYOUT RULES:',
      '1. Keep 100% of the inner subjects, medicine packs, bottles, tablets, people, brand logos, product names, compositions, phone numbers, MRP/pricing, badges, and text from the original poster COMPLETELY INTACT, sharp, legible, and properly arranged inside the 16:9 box without cutting anything off.',
      '2. Do NOT alter, misspell, erase, distort, or crop out any existing text, logo, or product.',
      '3. If the input image has any dark/blurred pillarbox sidebars or blank edges on the left or right, REMOVE those dark blurred sidebars completely and seamlessly extend the poster’s actual bright background gradients, lighting, and studio design edge-to-edge across the full 16:9 canvas with zero borders or vertical cut seams.',
    ].join(' ');

    const result = await callGeminiImageOutpaint({
      base64,
      mime,
      targetAspectRatio: '16:9',
      prompt: outpaintPrompt,
    });

    if (!result.imageBase64) {
      return res.status(result.errorStatus === 401 || result.errorStatus === 403 ? 403 : 502).json({
        success: false,
        fallbackAllowed: true,
        code: result.errorStatus === 401 || result.errorStatus === 403 ? 'INVALID_API_KEY' : 'OUTPAINT_UNAVAILABLE',
        message: result.errorMessage || 'AI image outpainting unavailable on current key; using studio canvas fallback.',
      });
    }

    return res.json({
      success: true,
      method: 'ai-outpaint',
      modelUsed: result.modelUsed,
      imageBase64: `data:${result.mimeType};base64,${result.imageBase64}`,
    });
  } catch (err) {
    console.error('Hero slide AI outpaint error:', err);
    return res.status(500).json({
      success: false,
      fallbackAllowed: true,
      message: err.message || 'Failed to regenerate 16:9 hero banner image.',
    });
  }
});

// @desc    Analyze uploaded medicine/product image using Vision AI + OCR + Grounded Medical Verification
// @route   POST /api/ai/analyze-product-image
// @access  Private/Admin (requires canManageProducts)
router.post('/analyze-product-image', protect, adminOnly, checkPermission('canManageProducts'), async (req, res) => {
  try {
    if (!checkRateLimit(req)) {
      return res.status(429).json({
        success: false,
        verified: false,
        lowConfidence: true,
        verificationMessage: UNVERIFIED_PRODUCT_MESSAGE,
        message: 'Too many AI analysis requests. Please wait a moment and try again.',
      });
    }

    const { base64, mime } = await resolveBannerImageInput(req.body || {});
    if (!base64) {
      return res.status(400).json({
        success: false,
        verified: false,
        lowConfidence: true,
        verificationMessage: UNVERIFIED_PRODUCT_MESSAGE,
        message: 'Please provide a valid product image file or image URL.',
      });
    }

    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return res.status(400).json({
        success: false,
        verified: false,
        lowConfidence: true,
        verificationMessage: UNVERIFIED_PRODUCT_MESSAGE,
        message: 'Unsupported image format. Please use JPG, PNG, or WEBP.',
      });
    }

    if (base64.length > MAX_IMAGE_BASE64_LEN) {
      return res.status(400).json({
        success: false,
        verified: false,
        lowConfidence: true,
        verificationMessage: UNVERIFIED_PRODUCT_MESSAGE,
        message: 'Image exceeds 4.5MB limit for AI analysis.',
      });
    }

    const currentProductId = req.body?.currentProductId ? String(req.body.currentProductId).trim() : '';
    const analysis = await analyzeProductImage({
      base64,
      mime,
      currentProductId,
      callGemini,
      getResolvedGeminiApiKey,
    });

    return res.json(analysis);
  } catch (err) {
    console.error('AI product image analysis error:', err);
    return res.status(500).json({
      success: false,
      verified: false,
      lowConfidence: true,
      verificationMessage: UNVERIFIED_PRODUCT_MESSAGE,
      message: err.message || 'Failed to analyze product image.',
    });
  }
});

// @desc    Inspect AI Vision key status (masked) for Admin Portal
// @route   GET /api/ai/config
// @access  Admin / SuperAdmin
router.get('/config', protect, adminOnly, async (req, res) => {
  try {
    const { apiKey, source } = await getResolvedGeminiApiKey();
    const maskedKey = apiKey && apiKey.length > 10 ? `${apiKey.slice(0, 6)}...${apiKey.slice(-4)}` : '';
    return res.json({
      success: true,
      geminiConfigured: Boolean(apiKey),
      source,
      maskedKey,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// @desc    Save Gemini API Key securely into database SiteSettings
// @route   PUT /api/ai/config
// @access  SuperAdmin Only
router.put('/config', protect, superAdminOnly, async (req, res) => {
  try {
    const rawKey = String(req.body?.geminiApiKey || '').trim();
    if (!rawKey || rawKey.length < 12) {
      return res.status(400).json({ success: false, message: 'Please enter a valid Gemini API key.' });
    }

    await SiteSetting.findOneAndUpdate(
      { key: 'ai_credentials' },
      { value: { geminiApiKey: rawKey, updatedAt: new Date().toISOString() } },
      { upsert: true, new: true }
    );
    clearGeminiKeyCache();

    return res.json({
      success: true,
      message: 'Gemini Vision API key saved securely to database! Auto-Extract is now active.',
      geminiConfigured: true,
      source: process.env.GEMINI_API_KEY ? 'env' : 'database',
      maskedKey: `${rawKey.slice(0, 6)}...${rawKey.slice(-4)}`,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to save API key: ' + err.message });
  }
});

// @desc    Get AI Studio configuration (Admin only)
// @route   GET /api/ai/admin/config
// @access  Private/Admin
router.get('/admin/config', protect, adminOnly, async (req, res) => {
  try {
    const [{ apiKey }, liveSettings] = await Promise.all([
      getResolvedGeminiApiKey(),
      getLiveSettings(),
    ]);
    return res.json({
      success: true,
      geminiEnabled: Boolean(apiKey),
      config: {
        responseLanguage: liveSettings.responseLanguage || 'auto',
        customInstructions: liveSettings.customInstructions || '',
        customKnowledgeDocs: liveSettings.customKnowledgeDocs || [],
        customSynonyms: liveSettings.customSynonyms || [],
        whatsappNumber: liveSettings.whatsappNumber || '919909923130',
        enableVoice: liveSettings.enableVoice !== false,
        enableSlipScanner: liveSettings.enableSlipScanner !== false,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load AI Studio settings' });
  }
});

// @desc    Update AI Studio configuration (Admin only)
// @route   PUT /api/ai/admin/config
// @access  Private/Admin
router.put('/admin/config', protect, adminOnly, async (req, res) => {
  try {
    const body = req.body || {};
    const allowedLangs = ['auto', 'en', 'gu', 'hi'];
    const responseLanguage = allowedLangs.includes(body.responseLanguage) ? body.responseLanguage : 'auto';
    const customInstructions =
      typeof body.customInstructions === 'string' ? body.customInstructions.trim().slice(0, 2000) : '';
    const whatsappNumber =
      String(body.whatsappNumber || '919909923130')
        .replace(/\D/g, '')
        .slice(0, 15) || '919909923130';

    const customKnowledgeDocs = Array.isArray(body.customKnowledgeDocs)
      ? body.customKnowledgeDocs
          .filter((d) => d && typeof d.title === 'string' && d.title.trim() && typeof d.content === 'string' && d.content.trim())
          .slice(0, 30)
          .map((d, idx) => ({
            id: String(d.id || `custom_${Date.now()}_${idx}`),
            title: d.title.trim().slice(0, 120),
            keywords: Array.isArray(d.keywords)
              ? d.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 20)
              : String(d.keywords || '')
                  .split(',')
                  .map((k) => k.trim())
                  .filter(Boolean)
                  .slice(0, 20),
            content: d.content.trim().slice(0, 3000),
            enabled: d.enabled !== false,
          }))
      : [];

    const customSynonyms = Array.isArray(body.customSynonyms)
      ? body.customSynonyms
          .filter((s) => s && typeof s.alias === 'string' && s.alias.trim() && typeof s.target === 'string' && s.target.trim())
          .slice(0, 100)
          .map((s, idx) => ({
            id: String(s.id || `syn_${Date.now()}_${idx}`),
            alias: s.alias.trim().toLowerCase().slice(0, 80),
            target: s.target.trim().slice(0, 120),
            enabled: s.enabled !== false,
          }))
      : [];

    const updatedValue = {
      responseLanguage,
      customInstructions,
      customKnowledgeDocs,
      customSynonyms,
      whatsappNumber,
      enableVoice: body.enableVoice !== false,
      enableSlipScanner: body.enableSlipScanner !== false,
    };

    await SiteSetting.findOneAndUpdate(
      { key: 'aiSettings' },
      { value: updatedValue },
      { upsert: true, new: true }
    );

    clearEngineCaches();

    return res.json({
      success: true,
      message: 'AI Studio configuration saved successfully',
      config: updatedValue,
    });
  } catch (err) {
    console.error('Error updating AI Studio config:', err);
    return res.status(500).json({ success: false, message: 'Failed to save AI Studio settings' });
  }
});

// @desc    Get AI Chat Analytics & Unmatched Medicine Demands (Admin only, MySQL compatible)
// @route   GET /api/ai/admin/analytics
// @access  Private/Admin
router.get('/admin/analytics', protect, adminOnly, async (req, res) => {
  try {
    const [totalSessions, totalQueries, recentLogs] = await Promise.all([
      ChatSession.countDocuments(),
      AiQueryLog.countDocuments(),
      AiQueryLog.find({}).sort({ createdAt: -1 }).limit(500).lean(),
    ]);

    const langMap = new Map();
    const topMap = new Map();
    const unmatchedMap = new Map();

    let helpfulCount = 0;
    let needsImprovementCount = 0;
    for (const row of recentLogs || []) {
      const qStr = String(row.query || '');
      if (qStr.startsWith('[FEEDBACK:')) {
        if (qStr.startsWith('[FEEDBACK:UP]')) helpfulCount += 1;
        else needsImprovementCount += 1;
        continue;
      }
      const lang = row.detectedLanguage || 'en';
      langMap.set(lang, (langMap.get(lang) || 0) + 1);

      if (row.isPharma && row.query) {
        const key = String(row.query).trim().toLowerCase();
        const prev = topMap.get(key) || { query: key, count: 0, totalMatched: 0 };
        prev.count += 1;
        prev.totalMatched += Number(row.matchedCount || 0);
        topMap.set(key, prev);

        if (Number(row.matchedCount || 0) === 0) {
          const uPrev = unmatchedMap.get(key) || { query: key, count: 0, lastAsked: row.createdAt };
          uPrev.count += 1;
          if (!uPrev.lastAsked || String(row.createdAt || '') > String(uPrev.lastAsked)) {
            uPrev.lastAsked = row.createdAt;
          }
          unmatchedMap.set(key, uPrev);
        }
      }
    }

    const languageBreakdown = Array.from(langMap.entries())
      .map(([language, count]) => ({ language, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topQueries = Array.from(topMap.values())
      .map((q) => ({ query: q.query, count: q.count, avgMatched: Math.round(q.totalMatched / q.count) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const unmatchedQueries = Array.from(unmatchedMap.values())
      .sort((a, b) => b.count - a.count || String(b.lastAsked || '').localeCompare(String(a.lastAsked || '')))
      .slice(0, 15);

    return res.json({
      success: true,
      analytics: {
        totalSessions,
        totalQueries,
        languageBreakdown,
        topQueries,
        unmatchedQueries,
        feedbackStats: { helpful: helpfulCount, needsImprovement: needsImprovementCount },
      },
    });
  } catch (err) {
    console.error('Error fetching AI analytics:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch AI analytics' });
  }
});

// @desc    Submit user feedback (thumbs up/down) for AI training & quality tracking
// @route   POST /api/ai/feedback
// @access  Public (optionalProtect)
router.post('/feedback', optionalProtect, async (req, res) => {
  try {
    if (!checkRateLimit(req)) {
      return res.status(429).json({ success: false, message: 'Too many requests' });
    }
    const { query = '', reply = '', rating = 'up', sessionId = '' } = req.body || {};
    const cleanRating = rating === 'down' ? 'down' : 'up';
    await AiQueryLog.create({
      query: `[FEEDBACK:${cleanRating.toUpperCase()}] ${String(query || '').slice(0, 420)}`,
      detectedLanguage: 'feedback',
      isPharma: true,
      matchedCount: cleanRating === 'up' ? 1 : 0,
      usedFallback: cleanRating === 'down',
      userId: req.user?._id ? String(req.user._id) : null,
      sessionId: String(sessionId || '').slice(0, 80),
      replyPreview: String(reply || '').slice(0, 300),
    }).catch(() => {});
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to save feedback' });
  }
});

// @desc    1-Click Train AI Synonym / Alias from Admin Studio
// @route   POST /api/ai/admin/train-synonym
// @access  Private/Admin
router.post('/admin/train-synonym', protect, adminOnly, async (req, res) => {
  try {
    const alias = String(req.body?.alias || '').trim().toLowerCase().slice(0, 80);
    const target = String(req.body?.target || '').trim().slice(0, 120);
    if (!alias || !target) {
      return res.status(400).json({ success: false, message: 'Both alias and target product/salt are required.' });
    }
    const doc = await SiteSetting.findOne({ key: 'aiSettings' }).lean();
    const existing = doc?.value || {};
    const prevSyns = Array.isArray(existing.customSynonyms) ? existing.customSynonyms : [];
    const filtered = prevSyns.filter((s) => String(s.alias || '').toLowerCase() !== alias);
    const nextSyns = [
      { id: `syn_${Date.now()}`, alias, target, enabled: true },
      ...filtered,
    ].slice(0, 100);

    await SiteSetting.findOneAndUpdate(
      { key: 'aiSettings' },
      { value: { ...existing, customSynonyms: nextSyns } },
      { upsert: true, new: true }
    );
    clearEngineCaches();
    return res.json({ success: true, customSynonyms: nextSyns });
  } catch (err) {
    console.error('Error training AI synonym:', err);
    return res.status(500).json({ success: false, message: 'Failed to train synonym' });
  }
});

// @desc    Check AI service status
// @route   GET /api/ai/status
// @access  Public
router.get('/status', async (req, res) => {
  const { apiKey } = await getResolvedGeminiApiKey();
  const geminiEnabled = Boolean(apiKey);
  const liveSettings = await getLiveSettings();
  res.json({
    active: true,
    assistantName: 'Niyanshu',
    geminiEnabled,
    visionSupported: geminiEnabled,
    streamingSupported: true,
    agentToolsSupported: true,
    slipScannerSupported: geminiEnabled && liveSettings.enableSlipScanner !== false,
    voiceSupported: liveSettings.enableVoice !== false,
    whatsappNumber: liveSettings.whatsappNumber || '919909923130',
    webSearchGrounding: geminiEnabled,
    mode: geminiEnabled ? 'niyanshu-gemini-agentic-rag' : 'niyanshu-smart-rag',
    provider: geminiEnabled
      ? 'Niyanshu (Gemini Streaming Agent + Multilingual Mirror RAG)'
      : 'Niyanshu (Live Catalog & Account RAG Engine)',
    service: 'Niyanshu — Niyansh Pharma AI Assistant',
    responseLanguage: liveSettings.responseLanguage || 'auto',
    supportedInputLanguages: ['en', 'gu', 'hi', 'mr', 'bn', 'ta', 'te', 'pa', 'ar', 'fr', 'es'],
  });
});

module.exports = router;
