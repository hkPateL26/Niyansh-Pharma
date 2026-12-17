const https = require('https');

const SITE_HOST = 'niyanshpharma.com';
const SITE_ORIGIN = `https://${SITE_HOST}`;
const DEFAULT_INDEXNOW_KEY = '9c4e7a2b5d8f1e3a6c0b9d4f2a7e5c18';

function getIndexNowKey() {
  return (process.env.INDEXNOW_KEY && process.env.INDEXNOW_KEY.trim()) || DEFAULT_INDEXNOW_KEY;
}

/**
 * Fire-and-forget notification to IndexNow (Bing, Yandex, Seznam, Naver, etc.)
 * Never throws or blocks API responses.
 */
function notifyIndexNow(urls = []) {
  try {
    if (process.env.NODE_ENV === 'test') return;
    if (!Array.isArray(urls) || urls.length === 0) return;

    const key = getIndexNowKey();
    const urlList = [...new Set(
      urls
        .filter((u) => typeof u === 'string' && u.trim())
        .map((u) => {
          const trimmed = u.trim();
          if (/^https?:\/\//i.test(trimmed)) return trimmed;
          return `${SITE_ORIGIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
        })
    )].slice(0, 10000);

    if (urlList.length === 0) return;

    const payload = JSON.stringify({
      host: SITE_HOST,
      key,
      keyLocation: `${SITE_ORIGIN}/${key}.txt`,
      urlList,
    });

    const req = https.request(
      {
        hostname: 'api.indexnow.org',
        port: 443,
        path: '/indexnow',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 4000,
      },
      (res) => {
        res.resume();
      }
    );

    req.on('timeout', () => {
      req.destroy();
    });
    req.on('error', () => {
      // Silently ignore network errors so API responses are never affected
    });

    req.write(payload);
    req.end();
  } catch {
    // Never throw from fire-and-forget SEO ping
  }
}

module.exports = {
  getIndexNowKey,
  notifyIndexNow,
};
