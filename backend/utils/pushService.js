const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const User = require('../models/User');
const { cleanMobile10 } = require('./billingSync');

let admin = null;
try {
  admin = require('firebase-admin');
} catch {
  admin = null;
}

let initAttempted = false;
let initSucceeded = false;
let activeTransport = null; // 'firebase-admin' | 'fcm-http-v1' | null
let lastInitError = null;
let lastProjectId = null;
let cachedServiceAccount = null;
let cachedOAuthToken = null; // { accessToken: string, expiresAtMs: number }

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

function isRawApnsHexToken(token) {
  return /^[a-fA-F0-9]{64,256}$/.test(String(token || '').trim());
}

function normalizeTokenEntries(raw, fallbackPlatform = null) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [raw];
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const isObj = item && typeof item === 'object';
    const tok = String(isObj ? item.token : item || '').trim();
    if (!tok || seen.has(tok)) continue;
    seen.add(tok);
    const inferredPlatform = isRawApnsHexToken(tok) ? 'ios' : 'android';
    const rawPlat = String((isObj ? item.platform : fallbackPlatform) || inferredPlatform)
      .trim()
      .toLowerCase();
    const platform = rawPlat === 'ios' ? 'ios' : 'android';
    const rawType = String((isObj ? item.tokenType : '') || '').trim().toLowerCase();
    const tokenType =
      rawType === 'apns' || (platform === 'ios' && isRawApnsHexToken(tok)) ? 'apns' : 'fcm';
    out.push({
      token: tok,
      platform,
      tokenType,
      updatedAt: (isObj && item.updatedAt) || new Date().toISOString(),
    });
  }
  return out;
}

function normalizeTokens(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [raw];
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const tok = String(item && typeof item === 'object' ? item.token : item || '').trim();
    if (!tok || seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
  }
  return out;
}

function loadServiceAccountFromEnv() {
  const b64 = String(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || '').trim();
  if (b64) {
    const decoded = Buffer.from(b64, 'base64').toString('utf8');
    return JSON.parse(decoded);
  }

  const rawJson = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    return JSON.parse(rawJson);
  }

  const rawPath = String(process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '').trim();
  if (rawPath) {
    const resolved = path.isAbsolute(rawPath) ? rawPath : path.resolve(process.cwd(), rawPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`FIREBASE_SERVICE_ACCOUNT_PATH not found: ${resolved}`);
    }
    return JSON.parse(fs.readFileSync(resolved, 'utf8'));
  }

  return null;
}

function normalizeServiceAccount(sa) {
  if (!sa || typeof sa !== 'object') return null;
  const normalized = { ...sa };
  if (typeof normalized.private_key === 'string') {
    normalized.private_key = normalized.private_key.replace(/\\n/g, '\n');
  }
  return normalized;
}

/**
 * Create a signed RS256 OAuth2 assertion JWT using Node's built-in crypto module.
 * Never logs or exposes private keys or generated JWT strings.
 */
function createServiceAccountJwt(serviceAccount, nowSec = Math.floor(Date.now() / 1000)) {
  if (!serviceAccount?.client_email || !serviceAccount?.private_key) {
    throw new Error('Service account is missing client_email or private_key');
  }
  const tokenUri = serviceAccount.token_uri || DEFAULT_TOKEN_URI;
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimsB64 = Buffer.from(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: FCM_SCOPE,
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString('base64url');

  const unsigned = `${headerB64}.${claimsB64}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const privateKey = String(serviceAccount.private_key).replace(/\\n/g, '\n');
  const signatureB64 = signer.sign(privateKey, 'base64url');
  return `${unsigned}.${signatureB64}`;
}

async function getGoogleOAuthAccessToken(serviceAccount) {
  if (cachedOAuthToken && Date.now() < cachedOAuthToken.expiresAtMs - 120000) {
    return cachedOAuthToken.accessToken;
  }
  if (typeof fetch !== 'function') {
    throw new Error('Global fetch() is unavailable; Node.js >= 18 is required for fcm-http-v1 transport');
  }

  const assertion = createServiceAccountJwt(serviceAccount);
  const tokenUri = serviceAccount.token_uri || DEFAULT_TOKEN_URI;
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const resp = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.access_token) {
    const errCode = data?.error || `http-${resp.status}`;
    throw new Error(`OAuth2 token exchange failed (${errCode})`);
  }

  const expiresInSec = Math.max(60, Number(data.expires_in) || 3600);
  cachedOAuthToken = {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1000,
  };
  return cachedOAuthToken.accessToken;
}

function ensureInitialized() {
  if (admin && admin.apps && admin.apps.length > 0) {
    initSucceeded = true;
    activeTransport = 'firebase-admin';
    if (!lastProjectId) {
      lastProjectId = admin.app()?.options?.projectId || null;
    }
    lastInitError = null;
    return true;
  }
  if (initAttempted && initSucceeded && activeTransport) {
    return true;
  }
  if (initAttempted && !initSucceeded) {
    return false;
  }
  initAttempted = true;

  try {
    const rawSa = loadServiceAccountFromEnv();
    if (!rawSa) {
      lastInitError = 'No Firebase credentials configured (FIREBASE_SERVICE_ACCOUNT_BASE64 / JSON / PATH unset)';
      activeTransport = null;
      console.warn(`[PushService] ${lastInitError}. Push notifications disabled.`);
      return false;
    }

    const serviceAccount = normalizeServiceAccount(rawSa);
    lastProjectId = typeof serviceAccount.project_id === 'string' ? serviceAccount.project_id : null;

    if (!lastProjectId || !serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error('Firebase service account JSON is missing project_id, client_email, or private_key');
    }

    if (
      admin &&
      admin.credential &&
      typeof admin.credential.cert === 'function' &&
      typeof admin.initializeApp === 'function'
    ) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: lastProjectId,
      });
      initSucceeded = true;
      activeTransport = 'firebase-admin';
      lastInitError = null;
      console.log(`[PushService] Initialized via firebase-admin (projectId=${lastProjectId}).`);
      return true;
    }

    if (typeof fetch !== 'function') {
      throw new Error('firebase-admin missing and global fetch() unavailable (requires Node.js >= 18)');
    }

    cachedServiceAccount = serviceAccount;
    initSucceeded = true;
    activeTransport = 'fcm-http-v1';
    lastInitError = null;
    console.log(`[PushService] Initialized via zero-dep fcm-http-v1 fallback (projectId=${lastProjectId}).`);
    return true;
  } catch (err) {
    initSucceeded = false;
    activeTransport = null;
    lastInitError = err?.message || 'Firebase initialization failed';
    console.warn('[PushService] Failed to initialize FCM (server continuing):', lastInitError);
    return false;
  }
}

/**
 * Returns safe Firebase initialization status without exposing any keys or secrets.
 */
function getPushStatus() {
  const ready = ensureInitialized();
  return {
    configured: Boolean(ready),
    initError: ready ? null : lastInitError,
    projectId: lastProjectId,
    transport: ready ? activeTransport : null,
  };
}

async function resolveSingleTarget(target) {
  if (!target) return [];

  if (typeof target === 'object' && target._id) {
    const fresh = await User.findById(String(target._id));
    return fresh ? [fresh] : [target];
  }

  const raw = String(target).trim();
  if (!raw) return [];

  if (/^[a-fA-F0-9]{24}$/.test(raw)) {
    const byId = await User.findById(raw);
    return byId ? [byId] : [];
  }

  const clean10 = cleanMobile10(raw);
  if (clean10.length !== 10) return [];

  const spacedRegex = clean10.split('').join('[^0-9]*');
  const candidates = await User.find({
    $or: [
      { phone: clean10 },
      { phone: `+91${clean10}` },
      { phone: `91${clean10}` },
      { phone: `0${clean10}` },
      { phone: { $regex: spacedRegex } },
    ],
  });

  return (candidates || []).filter((u) => {
    const role = String(u?.role || '').toLowerCase();
    if (role === 'admin' || role === 'superadmin') return false;
    return cleanMobile10(u?.phone) === clean10;
  });
}

async function resolveTargetUsers(targetOrList) {
  const list = Array.isArray(targetOrList) ? targetOrList : [targetOrList];
  const seenIds = new Set();
  const resolved = [];

  for (const entry of list) {
    if (!entry) continue;
    const matches = await resolveSingleTarget(entry);
    for (const u of matches) {
      const id = String(u?._id || '');
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      resolved.push(u);
    }
  }
  return resolved;
}

function stringifyDataPayload(data = {}) {
  const out = {};
  if (!data || typeof data !== 'object') return out;
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    out[String(k)] = String(v);
  }
  return out;
}

function logPushSummary({ sent = 0, failed = 0, skipped = false, error = null }) {
  console.log(
    `[PushService] sent=${sent} failed=${failed} skipped=${skipped ? 1 : 0} error=${error || 'none'}`
  );
}

async function sendViaFcmHttpV1(tokens, { title, body, channelId, stringData }) {
  const accessToken = await getGoogleOAuthAccessToken(cachedServiceAccount);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(lastProjectId)}/messages:send`;

  const results = await Promise.all(
    tokens.map(async (token) => {
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: String(title),
                body: String(body),
              },
              data: stringData,
              android: {
                priority: 'HIGH',
                notification: {
                  channel_id: String(channelId || 'orders'),
                  sound: 'default',
                  default_sound: true,
                  color: '#07223B',
                  notification_priority: 'PRIORITY_HIGH',
                },
              },
            },
          }),
        });

        if (resp.ok) {
          return { success: true };
        }

        if (resp.status === 401) {
          cachedOAuthToken = null;
        }

        const errJson = await resp.json().catch(() => ({}));
        const fcmDetail = Array.isArray(errJson?.error?.details)
          ? errJson.error.details.find((d) => d?.errorCode)
          : null;
        const rawCode = fcmDetail?.errorCode || errJson?.error?.status || `HTTP_${resp.status}`;
        const rawMsg = String(errJson?.error?.message || '').toLowerCase();

        let normalizedCode = `fcm/${String(rawCode).toLowerCase()}`;
        if (rawCode === 'UNREGISTERED' || rawCode === 'NOT_FOUND') {
          normalizedCode = 'messaging/registration-token-not-registered';
        } else if (rawCode === 'INVALID_ARGUMENT' && rawMsg.includes('registration token')) {
          normalizedCode = 'messaging/invalid-registration-token';
        }

        return { success: false, error: { code: normalizedCode } };
      } catch (reqErr) {
        return { success: false, error: { code: reqErr?.message || 'network-error' } };
      }
    })
  );

  const successCount = results.filter((r) => r.success).length;
  return {
    successCount,
    failureCount: results.length - successCount,
    responses: results,
  };
}

/**
 * Send a high-priority Android FCM notification to a single target OR an array of targets
 * (e.g. [order.user, order.retailerMobile]). Uses firebase-admin if installed, otherwise
 * zero-dependency FCM HTTP v1 (Node crypto RS256 JWT + fetch). Deduplicates users and tokens,
 * never throws, logs a concise summary, and prunes unregistered/invalid tokens.
 */
async function sendPushToUser(targets, { title, body, channelId = 'orders', data = {} } = {}) {
  try {
    if (!title || !body) {
      const res = { sent: 0, failed: 0, pruned: 0, skipped: true, reason: 'missing-content' };
      logPushSummary({ sent: 0, failed: 0, skipped: true, error: res.reason });
      return res;
    }

    if (!ensureInitialized()) {
      const res = {
        sent: 0,
        failed: 0,
        pruned: 0,
        skipped: true,
        reason: lastInitError || 'firebase-not-configured',
      };
      logPushSummary({ sent: 0, failed: 0, skipped: true, error: res.reason });
      return res;
    }

    const users = await resolveTargetUsers(targets);
    if (!users.length) {
      const res = { sent: 0, failed: 0, pruned: 0, skipped: true, reason: 'user-not-found' };
      logPushSummary({ sent: 0, failed: 0, skipped: true, error: res.reason });
      return res;
    }

    const uniqueTokens = [];
    const seenTokens = new Set();
    const tokenOwners = new Map();
    let apnsSkipped = 0;

    for (const userDoc of users) {
      const structured = normalizeTokenEntries(userDoc?.pushTokens);
      const legacy = normalizeTokens(userDoc?.fcmTokens);
      const apnsTokens = new Set(
        structured.filter((e) => e.tokenType === 'apns').map((e) => e.token)
      );
      const candidateTokens = [...legacy, ...structured.filter((e) => e.tokenType !== 'apns').map((e) => e.token)];
      apnsSkipped += apnsTokens.size;

      for (const tok of candidateTokens) {
        // Gracefully skip raw APNs hex tokens until APNs .p8 / FCM iOS bridge is configured (Bucket B)
        if (apnsTokens.has(tok) || isRawApnsHexToken(tok)) {
          apnsSkipped += 1;
          continue;
        }
        if (!tokenOwners.has(tok)) tokenOwners.set(tok, []);
        tokenOwners.get(tok).push(userDoc);
        if (!seenTokens.has(tok)) {
          seenTokens.add(tok);
          uniqueTokens.push(tok);
        }
      }
    }

    if (!uniqueTokens.length) {
      const reason = apnsSkipped > 0 ? 'apns-not-configured' : 'no-tokens-registered';
      const res = { sent: 0, failed: 0, pruned: 0, apnsSkipped, skipped: true, reason };
      logPushSummary({ sent: 0, failed: 0, skipped: true, error: reason });
      return res;
    }

    const stringData = stringifyDataPayload({
      ...data,
      channelId: String(channelId || 'orders'),
    });

    const response =
      activeTransport === 'firebase-admin'
        ? await admin.messaging().sendEachForMulticast({
            tokens: uniqueTokens,
            notification: {
              title: String(title),
              body: String(body),
            },
            data: stringData,
            android: {
              priority: 'high',
              notification: {
                channelId: String(channelId || 'orders'),
                sound: 'default',
                priority: 'high',
              },
            },
          })
        : await sendViaFcmHttpV1(uniqueTokens, {
            title,
            body,
            channelId,
            stringData,
          });

    const totalSent = Number(response.successCount || 0);
    const totalFailed = Number(response.failureCount || 0);

    const staleTokens = new Set();
    const errorCodes = new Set();
    (response.responses || []).forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code || 'unknown-error';
        errorCodes.add(code);
        if (INVALID_TOKEN_CODES.has(code)) {
          staleTokens.add(uniqueTokens[idx]);
        }
      }
    });

    let totalPruned = 0;
    if (staleTokens.size > 0) {
      const touchedUserIds = new Set();
      for (const stale of staleTokens) {
        for (const owner of tokenOwners.get(stale) || []) {
          const ownerId = String(owner?._id || '');
          if (!ownerId || touchedUserIds.has(ownerId)) continue;
          touchedUserIds.add(ownerId);
          const ownerTokens = normalizeTokens(owner?.fcmTokens);
          const remaining = ownerTokens.filter((tok) => !staleTokens.has(tok));
          const removed = ownerTokens.length - remaining.length;
          if (removed > 0) {
            totalPruned += removed;
            await User.findByIdAndUpdate(owner._id, { fcmTokens: remaining }).catch((err) => {
              console.warn('[PushService] Failed pruning stale FCM tokens:', err.message);
            });
          }
        }
      }
    }

    const errSummary = errorCodes.size > 0 ? Array.from(errorCodes).join(',') : null;
    logPushSummary({ sent: totalSent, failed: totalFailed, skipped: false, error: errSummary });

    return {
      sent: totalSent,
      failed: totalFailed,
      pruned: totalPruned,
      skipped: false,
      reason: errSummary,
      transport: activeTransport,
    };
  } catch (err) {
    const msg = err?.message || 'send-error';
    logPushSummary({ sent: 0, failed: 0, skipped: false, error: msg });
    return { sent: 0, failed: 0, pruned: 0, skipped: false, reason: msg, transport: activeTransport };
  }
}

module.exports = {
  isRawApnsHexToken,
  normalizeTokenEntries,
  normalizeTokens,
  resolveTargetUsers,
  getPushStatus,
  sendPushToUser,
  createServiceAccountJwt,
};
