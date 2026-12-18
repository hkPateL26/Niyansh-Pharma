/**
 * Cloudflare Turnstile Server-Side Verification Middleware
 * ---------------------------------------------------------
 * Verifies `turnstileToken` from request bodies against Cloudflare's
 * siteverify endpoint. Designed to protect public WEB form endpoints
 * (login, register, forgot-password, contact/enquiry) without breaking:
 *
 *  - Native mobile app requests (Expo/Android): these have NO browser
 *    `Origin`/`Referer` header, so they are never required to send a
 *    Turnstile token. They remain protected by Rate Limiting +
 *    Exponential Backoff + JWT/bcrypt.
 *  - Local development: if `TURNSTILE_SECRET_KEY` is not set, the
 *    middleware is a no-op (logs a warning once).
 *
 * Usage:
 *   const { verifyTurnstileToken, turnstileMiddleware } = require('./utils/turnstile');
 *   router.post('/login', turnstileMiddleware, handler);
 *
 * Env:
 *   TURNSTILE_SECRET_KEY  – Cloudflare Turnstile secret key (never commit).
 */

const fs = require('fs');
const https = require('https');
const { URLSearchParams } = require('url');

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 5000;

// Web origins allowed to be REQUIRED to present a Turnstile token.
const PROTECTED_WEB_ORIGINS = [
  'niyanshpharma.com',
  'niyanshpharma.in',
  'www.niyanshpharma.com',
  'www.niyanshpharma.in',
];

let secretKeyMissingWarned = false;

/**
 * Verify a Turnstile token with Cloudflare.
 * @param {string} token  - The `cf-turnstile-response` token from the widget.
 * @param {string} [remoteIp] - Optional caller IP (CF-Connecting-IP preferred).
 * @returns {Promise<{success: boolean, errors?: string[]}>}
 */
async function verifyTurnstileToken(token, remoteIp) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return { success: false, errors: ['missing-secret'] };
  }
  if (!token || typeof token !== 'string') {
    return { success: false, errors: ['missing-token'] };
  }

  const params = new URLSearchParams();
  params.append('secret', secret);
  params.append('response', token.trim());
  if (remoteIp) {
    params.append('remoteip', remoteIp);
  }

  return new Promise((resolve) => {
    try {
      const url = new URL(SITEVERIFY_URL);
      const options = {
        method: 'POST',
        hostname: url.hostname,
        path: url.pathname,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(params.toString()),
        },
        timeout: VERIFY_TIMEOUT_MS,
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data || '{}');
            resolve({
              success: Boolean(parsed.success),
              errors: Array.isArray(parsed['error-codes']) ? parsed['error-codes'] : [],
            });
          } catch (_) {
            resolve({ success: false, errors: ['invalid-response-format'] });
          }
        });
      });

      req.on('timeout', () => {
        req.destroy(new Error('timeout'));
        resolve({ success: false, errors: ['timeout'] });
      });

      req.on('error', () => {
        resolve({ success: false, errors: ['network-error'] });
      });

      req.write(params.toString());
      req.end();
    } catch (_) {
      resolve({ success: false, errors: ['request-failed'] });
    }
  });
}

/**
 * Detect whether the request comes from a real web browser origin
 * that we protect with Turnstile. Native mobile (Expo) requests have
 * no `Origin`/`Referer` and return false here.
 */
function isProtectedWebOrigin(req) {
  const headers = req.headers || {};
  const candidates = [];
  if (typeof headers.origin === 'string') candidates.push(headers.origin);
  if (typeof headers.referer === 'string') candidates.push(headers.referer);

  return candidates.some((value) => {
    try {
      const parsed = new URL(value);
      const host = parsed.hostname.toLowerCase();
      return PROTECTED_WEB_ORIGINS.includes(host) || host.endsWith('.niyanshpharma.com') || host.endsWith('.niyanshpharma.in');
    } catch (_) {
      return false;
    }
  });
}

/**
 * Extract the best-guess client IP (Cloudflare-aware) for remoteip param.
 */
function getClientIp(req) {
  const cfIp = req.headers && req.headers['cf-connecting-ip'];
  if (cfIp && typeof cfIp === 'string') return cfIp.trim();
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (xff && typeof xff === 'string') return xff.split(',')[0].trim();
  return req.ip || (req.socket && req.socket.remoteAddress) || undefined;
}

/**
 * Clean up any multer temp file if Turnstile rejects a multipart request.
 */
function cleanupUploadedFile(req) {
  if (req && req.file && req.file.path) {
    fs.unlink(req.file.path, () => {});
  }
}

/**
 * Express middleware factory.
 *
 * Behavior:
 *  1. If TURNSTILE_SECRET_KEY is unset (local dev / disabled) → warn once, next().
 *  2. If request is NOT from a protected web origin (native mobile, server-to-server) → next().
 *  3. If request IS from a protected web origin:
 *     - token present  → verify with Cloudflare; 403 on failure.
 *     - token missing  → 403 (web browsers must always pass Turnstile).
 */
function turnstileMiddleware(options = {}) {
  const { requireToken = true } = options;
  return async function turnstileGuard(req, res, next) {
    const secret = process.env.TURNSTILE_SECRET_KEY;

    // 1. No secret configured → disabled (local dev / mobile-only stage).
    if (!secret) {
      if (!secretKeyMissingWarned) {
        console.warn('[turnstile] TURNSTILE_SECRET_KEY not set — Turnstile verification is DISABLED for this environment.');
        secretKeyMissingWarned = true;
      }
      return next();
    }

    // 2. Only enforce for browser-originated requests from our web domains.
    const isWeb = isProtectedWebOrigin(req);
    if (!isWeb) {
      return next();
    }

    const token = req.body && (req.body.turnstileToken || req.body['cf-turnstile-response']);
    const remoteIp = getClientIp(req);

    // 3a. Missing token on a protected web form.
    if (!token || typeof token !== 'string' || !token.trim()) {
      if (!requireToken) return next();
      console.warn('[turnstile] rejected request:', {
        reason: 'missing-token',
        path: req.originalUrl || req.path,
        origin: req.headers && (req.headers.origin || req.headers.referer),
        remoteIp: remoteIp || 'unknown',
      });
      cleanupUploadedFile(req);
      return res.status(403).json({
        success: false,
        message: 'Security verification failed. Please try again.',
        error: 'turnstile-token-missing',
      });
    }

    // 3b. Verify with Cloudflare siteverify.
    const result = await verifyTurnstileToken(token, remoteIp);
    if (!result.success) {
      console.warn('[turnstile] rejected request:', {
        reason: 'siteverify-failed',
        errorCodes: result.errors || [],
        path: req.originalUrl || req.path,
        origin: req.headers && (req.headers.origin || req.headers.referer),
        remoteIp: remoteIp || 'unknown',
      });
      cleanupUploadedFile(req);
      return res.status(403).json({
        success: false,
        message: 'Security verification failed. Please try again.',
        error: 'turnstile-verification-failed',
      });
    }

    return next();
  };
}

module.exports = {
  verifyTurnstileToken,
  turnstileMiddleware,
  isProtectedWebOrigin,
};
