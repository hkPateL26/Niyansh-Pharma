import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.resolve(__dirname, '../src/locales');
const langs = ['en', 'gu', 'hi'];
const namespaces = ['common', 'home', 'products', 'pages', 'b2b', 'admin'];

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj || {})) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, p));
    } else {
      keys.push(p);
    }
  }
  return keys;
}

let hasError = false;
let totalKeys = 0;

for (const ns of namespaces) {
  const enFile = path.join(localesDir, 'en', `${ns}.json`);
  const enData = JSON.parse(fs.readFileSync(enFile, 'utf8'));
  const enKeys = flattenKeys(enData);
  totalKeys += enKeys.length;
  const enSet = new Set(enKeys);

  for (const lng of langs.slice(1)) {
    const targetFile = path.join(localesDir, lng, `${ns}.json`);
    if (!fs.existsSync(targetFile)) {
      console.error(`Missing file: ${lng}/${ns}.json`);
      hasError = true;
      continue;
    }
    const targetData = JSON.parse(fs.readFileSync(targetFile, 'utf8'));
    const targetKeys = new Set(flattenKeys(targetData));

    const missing = enKeys.filter((k) => !targetKeys.has(k));
    const extra = [...targetKeys].filter((k) => !enSet.has(k));

    if (missing.length > 0) {
      console.error(`[${lng}/${ns}.json] Missing ${missing.length} keys:`, missing.slice(0, 10));
      hasError = true;
    }
    if (extra.length > 0) {
      console.warn(`[${lng}/${ns}.json] Extra ${extra.length} keys:`, extra.slice(0, 10));
    }
  }
}

if (hasError) {
  process.exit(1);
}
console.log(`i18n check passed: ${totalKeys} keys across ${namespaces.length} namespaces are 100% synced in en, gu, hi.`);
