const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { protect, adminOnly, superAdminOnly, optionalProtect } = require('../middleware/authMiddleware');
const Product = require('../models/Product');
const ChatSession = require('../models/ChatSession');
const SiteSetting = require('../models/SiteSetting');
const {
  detectLanguage,
  isPharmaDomainQuery,
  detectIntent,
  searchCatalogAndContext,
  buildSystemInstruction,
  trySafeMathExpression,
  lookupPublicKnowledge,
  generateSmartFallbackReply,
  getLiveSettings,
} = require('../utils/aiCatalogEngine');
const { detectPromptInjection } = require('../utils/pharmaKnowledgeBase');

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LEN = 6 * 1024 * 1024; // ~4.5MB binary
const MAX_MESSAGE_LEN = 4000;

// In-memory sliding-window rate limiter (per IP) to protect AI & DB endpoints
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 40;
const rateLimitStore = new Map();

function checkRateLimit(req) {
  const ip =
    (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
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
}) {
  const { apiKey } = await getResolvedGeminiApiKey();
  if (!apiKey) return { text: null, usedWebSearch: false, errorStatus: 503, errorMessage: 'GEMINI_API_KEY is not configured' };

  const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-2.5-flash'];
  const searchAttempts = enableWebSearch ? [true, false] : [false];
  let lastErrorStatus = 0;
  let lastErrorMessage = '';

  for (const useSearch of searchAttempts) {
    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const payload = {
          contents,
          generationConfig: {
            temperature,
            maxOutputTokens,
          },
        };

        if (responseMimeType) {
          payload.generationConfig.responseMimeType = responseMimeType;
        }

        if (systemInstruction) {
          payload.systemInstruction = {
            parts: [{ text: systemInstruction }],
          };
        }

        if (useSearch) {
          payload.tools = [{ google_search: {} }];
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 22000);

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const candidate = data?.candidates?.[0];
          const text = candidate?.content?.parts
            ?.filter((p) => !p?.thought && typeof p?.text === 'string')
            .map((p) => p.text)
            .join('')
            .trim();
          if (text) {
            const sources = useSearch ? formatGroundingSources(candidate) : '';
            return { text: `${text}${sources}`.trim(), usedWebSearch: useSearch, modelUsed: model };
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
        }
      } catch (err) {
        lastErrorMessage = err.message || 'Network request failed';
        console.warn(`Gemini call error on ${model} (search=${useSearch}):`, err.message);
      }
    }
  }

  return { text: null, usedWebSearch: false, errorStatus: lastErrorStatus || 502, errorMessage: lastErrorMessage };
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
 * Extract brand/salt keywords from an uploaded medicine photo before DB lookup.
 */
async function extractMedicineTermsFromImage(imageBase64, imageMimeType) {
  const { text } = await callGemini({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: 'Read this medicine package/strip/bottle image and return ONLY a short space-separated list of the brand name, generic salt names, strength (e.g. 650mg), and manufacturer visible on the label. Do not add explanation.',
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
    maxOutputTokens: 100,
    temperature: 0.1,
    enableWebSearch: false,
  });

  return text ? text.replace(/[\r\n]+/g, ' ').trim() : '';
}

/**
 * Persist conversation turn to MongoDB ChatSession asynchronously (non-blocking).
 */
async function persistChatSession({ sessionId, userId, userQuery, aiReply, detectedLang }) {
  if (!sessionId || typeof sessionId !== 'string' || sessionId.length > 100) return;
  try {
    const cleanSid = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (!cleanSid) return;

    const existing = await ChatSession.findOne({ sessionId: cleanSid });
    const newTurns = [
      { role: 'user', text: userQuery.slice(0, 4000), detectedLanguage: detectedLang, timestamp: new Date() },
      { role: 'model', text: aiReply.slice(0, 8000), detectedLanguage: 'en', timestamp: new Date() },
    ];

    if (!existing) {
      await ChatSession.create({
        sessionId: cleanSid,
        userId: userId || null,
        title: userQuery.slice(0, 80),
        messages: newTurns,
        lastActiveAt: new Date(),
      });
    } else {
      existing.messages = [...existing.messages, ...newTurns].slice(-40);
      if (userId && !existing.userId) existing.userId = userId;
      existing.lastActiveAt = new Date();
      await existing.save();
    }
  } catch (err) {
    console.warn('ChatSession persistence notice:', err.message);
  }
}

// @desc    Chat with Niyanshu (Multilingual AI + Niyansh Pharma Specialist)
// @route   POST /api/ai/chat
// @access  Public (Wholesale PTR, stock quantities & batch details unlocked for approved users)
router.post('/chat', optionalProtect, async (req, res) => {
  try {
    if (!checkRateLimit(req)) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please wait a moment before sending another message.',
        reply: 'You are sending messages too quickly. Please wait a few seconds and try again.',
        suggestedProducts: [],
        followUpSuggestions: [],
      });
    }

    const {
      message = '',
      history = [],
      language = 'en',
      imageBase64 = '',
      imageMimeType = '',
      sessionId = '',
    } = req.body || {};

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
        return res.status(400).json({
          success: false,
          message: 'Unsupported image format. Please upload JPG, PNG, or WEBP.',
        });
      }
      if (cleanImageBase64.length > MAX_IMAGE_BASE64_LEN) {
        return res.status(400).json({
          success: false,
          message: 'Image size is too large. Please upload a photo under 4 MB.',
        });
      }
    }

    const rawMessage = typeof message === 'string' ? message.trim() : '';
    if (!rawMessage && !hasImage) {
      return res.status(400).json({ success: false, message: 'Message or image is required' });
    }
    if (rawMessage.length > MAX_MESSAGE_LEN) {
      return res.status(400).json({
        success: false,
        message: `Message is too long. Please keep messages under ${MAX_MESSAGE_LEN} characters.`,
      });
    }

    const userQuery = rawMessage || 'Identify this photograph and provide relevant information.';
    const isAuthorised = isUserAuthorisedForWholesale(req.user);
    const detectedLang = detectLanguage(userQuery, language);
    const intent = detectIntent(userQuery);
    const { apiKey: resolvedGeminiKey } = await getResolvedGeminiApiKey();
    const hasApiKey = Boolean(resolvedGeminiKey);
    const isPromptInjection = detectPromptInjection(userQuery);
    const isPharma = hasImage || isPharmaDomainQuery(userQuery, history);

    // 1. Live catalog + verified knowledge base retrieval
    let catalogData = {
      products: [],
      companies: [],
      bulletins: [],
      catalogStats: { totalProducts: 0, inStockProducts: 0, schemeProducts: 0, totalCompanies: 0, forms: [], categories: [] },
      searchNotes: [],
      usedHistoryContext: false,
      keywords: [],
      matchedIllnesses: [],
      knowledgeDocs: [],
      liveContact: null,
      responseLanguage: 'en',
    };

    if (!isPromptInjection && (isPharma || intent.isGreeting || intent.isSimpleExplainQuery || intent.isFollowUpMore)) {
      let effectiveSearchQuery = userQuery;
      if (hasImage && hasApiKey) {
        const extractedTerms = await extractMedicineTermsFromImage(cleanImageBase64, cleanMime);
        if (extractedTerms) {
          effectiveSearchQuery = `${rawMessage} ${extractedTerms}`.trim();
        }
      }

      catalogData = await searchCatalogAndContext({
        query: effectiveSearchQuery,
        history,
        isAuthorised,
      });
    } else {
      const liveSettings = await getLiveSettings();
      catalogData.liveContact = liveSettings.contact;
      catalogData.responseLanguage = liveSettings.responseLanguage;
    }

    // 2. Call Gemini with 16-turn conversation memory when configured and safe
    let aiReply = null;
    let usedWebSearch = false;

    if (hasApiKey && !isPromptInjection && !intent.isUnverifiedCredentialQuery) {
      const systemInstruction = buildSystemInstruction({
        isAuthorised,
        user: req.user,
        catalogData,
        hasImage,
        isPharma,
        webSearchEnabled: !isPharma,
        responseLanguage: catalogData.responseLanguage || 'en',
      });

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
        contents[contents.length - 1].parts = [{ text: `${prevText}\n${userQuery}`.trim() }, ...currentParts.slice(1)];
      } else {
        contents.push({ role: 'user', parts: currentParts });
      }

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

    // 3. Smart RAG Fallback when Gemini is unconfigured or unreachable
    const fallbackResult = await generateSmartFallbackReply({
      query: userQuery,
      intent,
      isAuthorised,
      catalogData,
      fuzzyNotes: catalogData.searchNotes,
      hasImage,
      history,
    });

    if (!aiReply) {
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
    }

    // Persist conversation session asynchronously
    persistChatSession({
      sessionId,
      userId: req.user?._id || null,
      userQuery,
      aiReply,
      detectedLang,
    });

    return res.json({
      success: true,
      assistantName: 'Niyanshu',
      reply: aiReply,
      suggestedProducts: isPharma && !isPromptInjection ? catalogData.products.slice(0, 6) : [],
      followUpSuggestions: fallbackResult.followUpSuggestions || [],
      isAuthorised,
      isPharma,
      usedWebSearch,
      detectedLanguage: detectedLang,
      responseLanguage: catalogData.responseLanguage || 'en',
      hasApiKey,
    });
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

// @desc    Retrieve saved conversation history for a session
// @route   GET /api/ai/history/:sessionId
// @access  Public (scoped by opaque client sessionId)
router.get('/history/:sessionId', async (req, res) => {
  try {
    const cleanSid = String(req.params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (!cleanSid) return res.json({ success: true, messages: [] });
    const session = await ChatSession.findOne({ sessionId: cleanSid }).lean();
    return res.json({
      success: true,
      messages: session?.messages || [],
      title: session?.title || 'Conversation',
    });
  } catch (err) {
    return res.json({ success: true, messages: [] });
  }
});

// @desc    Clear saved conversation history for a session
// @route   DELETE /api/ai/history/:sessionId
// @access  Public
router.delete('/history/:sessionId', async (req, res) => {
  try {
    const cleanSid = String(req.params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (cleanSid) {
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
    const src = imageUrl.trim();
    const dataMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/i.exec(src);
    if (dataMatch) {
      const mime = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
      return { base64: dataMatch[2].trim(), mime };
    }

    if (/^https?:\/\//i.test(src)) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(src, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) {
        throw new Error(`Could not fetch image URL (HTTP ${res.status})`);
      }
      const arrBuf = await res.arrayBuffer();
      const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const mime = ALLOWED_IMAGE_MIMES.has(ct) ? (ct === 'image/jpg' ? 'image/jpeg' : ct) : inferMimeFromPath(src);
      return { base64: Buffer.from(arrBuf).toString('base64'), mime };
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
      maxOutputTokens: 700,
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
    webSearchGrounding: geminiEnabled,
    mode: geminiEnabled ? 'niyanshu-gemini-rag' : 'niyanshu-smart-rag',
    provider: geminiEnabled ? 'Niyanshu (Gemini AI + Live Catalog RAG)' : 'Niyanshu (Live Catalog & Multilingual RAG Engine)',
    service: 'Niyanshu — Niyansh Pharma AI Assistant',
    responseLanguage: liveSettings.responseLanguage || 'en',
    supportedInputLanguages: ['en', 'gu', 'hi', 'mr', 'bn', 'ta', 'te', 'pa', 'ar', 'fr', 'es'],
  });
});

module.exports = router;
