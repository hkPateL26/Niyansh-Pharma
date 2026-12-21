const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const { cleanMobile10 } = require('./billingSync');

let admin = null;
try {
  admin = require('firebase-admin');
} catch {
  console.warn('[PushService] firebase-admin is not installed. Push notifications disabled.');
}

let initAttempted = false;
let initSucceeded = false;
let lastInitError = null;
let lastProjectId = null;

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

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
    const tok = String(item || '').trim();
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

function getFirebaseMessaging() {
  if (!admin) {
    lastInitError = 'firebase-admin module is not installed';
    return null;
  }
  if (admin.apps && admin.apps.length > 0) {
    initSucceeded = true;
    if (!lastProjectId) {
      lastProjectId = admin.app()?.options?.projectId || null;
    }
    return admin.messaging();
  }
  if (initAttempted && !initSucceeded) return null;
  initAttempted = true;

  try {
    const serviceAccount = loadServiceAccountFromEnv();
    if (!serviceAccount) {
      lastInitError = 'No Firebase credentials configured (FIREBASE_SERVICE_ACCOUNT_BASE64 / JSON / PATH unset)';
      console.warn(`[PushService] ${lastInitError}. Push notifications disabled.`);
      return null;
    }

    lastProjectId = typeof serviceAccount.project_id === 'string' ? serviceAccount.project_id : null;

    if (typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: lastProjectId || undefined,
    });
    initSucceeded = true;
    lastInitError = null;
    console.log(`[PushService] Firebase Admin initialized (projectId=${lastProjectId || 'unknown'}).`);
    return admin.messaging();
  } catch (err) {
    initSucceeded = false;
    lastInitError = err?.message || 'Firebase Admin initialization failed';
    console.warn('[PushService] Failed to initialize Firebase Admin (server continuing):', lastInitError);
    return null;
  }
}

/**
 * Returns safe Firebase initialization status without exposing any keys or secrets.
 */
function getPushStatus() {
  const messaging = getFirebaseMessaging();
  return {
    configured: Boolean(messaging),
    initError: messaging ? null : lastInitError,
    projectId: lastProjectId,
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

/**
 * Send a high-priority Android FCM notification to a single target OR an array of targets
 * (e.g. [order.user, order.retailerMobile]). Deduplicates users and tokens across targets,
 * never throws, logs a concise summary, and prunes unregistered/invalid tokens.
 */
async function sendPushToUser(targets, { title, body, channelId = 'orders', data = {} } = {}) {
  try {
    if (!title || !body) {
      const res = { sent: 0, failed: 0, pruned: 0, skipped: true, reason: 'missing-content' };
      logPushSummary({ sent: 0, failed: 0, skipped: true, error: res.reason });
      return res;
    }

    const messaging = getFirebaseMessaging();
    if (!messaging) {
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

    // Deduplicate tokens across all matched users while tracking owners for stale-token cleanup
    const uniqueTokens = [];
    const seenTokens = new Set();
    const tokenOwners = new Map();

    for (const userDoc of users) {
      const userTokens = normalizeTokens(userDoc?.fcmTokens);
      for (const tok of userTokens) {
        if (!tokenOwners.has(tok)) tokenOwners.set(tok, []);
        tokenOwners.get(tok).push(userDoc);
        if (!seenTokens.has(tok)) {
          seenTokens.add(tok);
          uniqueTokens.push(tok);
        }
      }
    }

    if (!uniqueTokens.length) {
      const res = { sent: 0, failed: 0, pruned: 0, skipped: true, reason: 'no-tokens-registered' };
      logPushSummary({ sent: 0, failed: 0, skipped: true, error: res.reason });
      return res;
    }

    const stringData = stringifyDataPayload({
      ...data,
      channelId: String(channelId || 'orders'),
    });

    const response = await messaging.sendEachForMulticast({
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
    };
  } catch (err) {
    const msg = err?.message || 'send-error';
    logPushSummary({ sent: 0, failed: 0, skipped: false, error: msg });
    return { sent: 0, failed: 0, pruned: 0, skipped: false, reason: msg };
  }
}

module.exports = {
  normalizeTokens,
  resolveTargetUsers,
  getPushStatus,
  sendPushToUser,
};
