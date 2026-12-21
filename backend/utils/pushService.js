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
  if (!admin) return null;
  if (admin.apps && admin.apps.length > 0) {
    initSucceeded = true;
    return admin.messaging();
  }
  if (initAttempted && !initSucceeded) return null;
  initAttempted = true;

  try {
    const serviceAccount = loadServiceAccountFromEnv();
    if (!serviceAccount) {
      console.warn(
        '[PushService] Firebase credentials not configured (set FIREBASE_SERVICE_ACCOUNT_BASE64, FIREBASE_SERVICE_ACCOUNT_JSON, or FIREBASE_SERVICE_ACCOUNT_PATH). Push notifications disabled.'
      );
      return null;
    }

    if (typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    initSucceeded = true;
    console.log('[PushService] Firebase Admin initialized.');
    return admin.messaging();
  } catch (err) {
    initSucceeded = false;
    console.warn('[PushService] Failed to initialize Firebase Admin (server continuing):', err.message);
    return null;
  }
}

async function resolveTargetUsers(userOrIdOrMobile) {
  if (!userOrIdOrMobile) return [];

  if (typeof userOrIdOrMobile === 'object' && userOrIdOrMobile._id) {
    const fresh = await User.findById(String(userOrIdOrMobile._id));
    return fresh ? [fresh] : [userOrIdOrMobile];
  }

  const raw = String(userOrIdOrMobile).trim();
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

function stringifyDataPayload(data = {}) {
  const out = {};
  if (!data || typeof data !== 'object') return out;
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    out[String(k)] = String(v);
  }
  return out;
}

/**
 * Send a high-priority Android FCM notification to a user (by User doc, _id, or 10-digit mobile).
 * Never throws; automatically prunes unregistered/invalid tokens.
 */
async function sendPushToUser(userOrIdOrMobile, { title, body, channelId = 'orders', data = {} } = {}) {
  try {
    if (!title || !body) {
      return { sent: 0, failed: 0, pruned: 0, skipped: 'missing-content' };
    }

    const messaging = getFirebaseMessaging();
    if (!messaging) {
      return { sent: 0, failed: 0, pruned: 0, skipped: 'firebase-not-configured' };
    }

    const users = await resolveTargetUsers(userOrIdOrMobile);
    if (!users.length) {
      return { sent: 0, failed: 0, pruned: 0, skipped: 'user-not-found' };
    }

    const stringData = stringifyDataPayload({
      ...data,
      channelId: String(channelId || 'orders'),
    });

    let totalSent = 0;
    let totalFailed = 0;
    let totalPruned = 0;

    for (const userDoc of users) {
      const tokens = normalizeTokens(userDoc?.fcmTokens);
      if (!tokens.length) continue;

      const response = await messaging.sendEachForMulticast({
        tokens,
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

      totalSent += Number(response.successCount || 0);
      totalFailed += Number(response.failureCount || 0);

      const staleTokens = new Set();
      (response.responses || []).forEach((resp, idx) => {
        if (!resp.success) {
          const code = resp.error?.code || '';
          if (INVALID_TOKEN_CODES.has(code)) {
            staleTokens.add(tokens[idx]);
          }
        }
      });

      if (staleTokens.size > 0 && userDoc._id) {
        const remaining = tokens.filter((tok) => !staleTokens.has(tok));
        totalPruned += staleTokens.size;
        await User.findByIdAndUpdate(userDoc._id, { fcmTokens: remaining }).catch((err) => {
          console.warn('[PushService] Failed pruning stale FCM tokens:', err.message);
        });
      }
    }

    return { sent: totalSent, failed: totalFailed, pruned: totalPruned };
  } catch (err) {
    console.warn('[PushService] sendPushToUser error (non-fatal):', err.message);
    return { sent: 0, failed: 0, pruned: 0, error: err.message };
  }
}

module.exports = {
  normalizeTokens,
  sendPushToUser,
};
