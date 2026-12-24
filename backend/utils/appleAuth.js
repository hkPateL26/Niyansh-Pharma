const crypto = require('crypto');

const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_KEYS_URL = 'https://appleid.apple.com/auth/keys';
const JWKS_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const ALLOWED_APPLE_CLIENT_IDS = new Set([
  process.env.APPLE_CLIENT_ID,
  'com.niyanshpharma.app',
].filter(Boolean));

let cachedJwks = { keys: [], fetchedAt: 0 };

function decodeBase64UrlJson(segment) {
  const raw = Buffer.from(String(segment || ''), 'base64url').toString('utf8');
  return JSON.parse(raw);
}

async function fetchAppleJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedJwks.keys.length > 0 && now - cachedJwks.fetchedAt < JWKS_TTL_MS) {
    return cachedJwks.keys;
  }
  if (typeof fetch !== 'function') {
    throw new Error('Global fetch() is unavailable; Node.js >= 18 is required for Apple Sign-In');
  }
  const resp = await fetch(APPLE_KEYS_URL, { method: 'GET' });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Apple public keys (HTTP ${resp.status})`);
  }
  const data = await resp.json();
  if (!Array.isArray(data?.keys) || data.keys.length === 0) {
    throw new Error('Apple JWKS response did not contain signing keys');
  }
  cachedJwks = { keys: data.keys, fetchedAt: now };
  return data.keys;
}

/**
 * Pure verifier for an Apple RS256 identityToken JWT against a single JWK.
 * Separated so unit tests can verify signature, issuer, audience, and expiry deterministically.
 */
function verifyJwtWithJwk(identityToken, jwk, options = {}) {
  const nowSec = Number.isFinite(options.nowSec) ? options.nowSec : Math.floor(Date.now() / 1000);
  const allowedAudiences = options.allowedAudiences || ALLOWED_APPLE_CLIENT_IDS;
  const clockSkewSec = Number.isFinite(options.clockSkewSec) ? options.clockSkewSec : 60;

  const parts = String(identityToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Apple identity token');
  }
  const [headerB64, payloadB64, sigB64] = parts;

  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    throw new Error('Invalid Apple identity token encoding');
  }

  if (header?.alg !== 'RS256') {
    throw new Error(`Unsupported Apple token algorithm: ${header?.alg || 'none'}`);
  }
  if (!jwk || typeof jwk !== 'object') {
    throw new Error('Missing Apple signing key');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const unsigned = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(sigB64, 'base64url');
  const isSigValid = crypto.verify('RSA-SHA256', unsigned, publicKey, signature);
  if (!isSigValid) {
    throw new Error('Invalid Apple identity token signature');
  }

  if (payload?.iss !== APPLE_ISSUER) {
    throw new Error('Invalid Apple token issuer');
  }

  const aud = payload?.aud;
  const audValid = Array.isArray(aud)
    ? aud.some((a) => allowedAudiences.has(a))
    : allowedAudiences.has(aud);
  if (!audValid) {
    throw new Error('Invalid Apple token audience');
  }

  const exp = Number(payload?.exp);
  if (!Number.isFinite(exp) || exp + clockSkewSec < nowSec) {
    throw new Error('Apple identity token has expired');
  }

  const iat = Number(payload?.iat);
  if (Number.isFinite(iat) && iat - clockSkewSec > nowSec) {
    throw new Error('Apple identity token issued in the future');
  }

  if (!payload?.sub || typeof payload.sub !== 'string') {
    throw new Error('Apple identity token missing subject (sub)');
  }

  return payload;
}

/**
 * Verifies an Apple identityToken JWT using Apple's live public JWKS endpoint.
 * Zero paid keys or third-party dependencies required.
 */
async function verifyAppleIdentityToken(identityToken) {
  const parts = String(identityToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Apple identity token');
  }
  let header;
  try {
    header = decodeBase64UrlJson(parts[0]);
  } catch {
    throw new Error('Invalid Apple identity token header');
  }
  if (header?.alg !== 'RS256' || !header?.kid) {
    throw new Error('Unsupported or incomplete Apple identity token header');
  }

  let keys = await fetchAppleJwks(false);
  let matched = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!matched) {
    keys = await fetchAppleJwks(true);
    matched = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  }
  if (!matched) {
    throw new Error('Matching Apple signing key not found');
  }

  return verifyJwtWithJwk(identityToken, matched);
}

module.exports = {
  APPLE_ISSUER,
  ALLOWED_APPLE_CLIENT_IDS,
  verifyJwtWithJwk,
  verifyAppleIdentityToken,
};
