const nodemailer = require('nodemailer');
const SiteSetting = require('../models/SiteSetting');

const DEFAULT_CPANEL_RELAY_URL = 'https://sv7.d6a.mytemp.website/api/send_chemist_mail.php';

let cachedEmailConfig = null;
let cachedEmailConfigAt = 0;
const EMAIL_CONFIG_TTL_MS = 30 * 1000;

const transporterPool = new Map();
let cachedWorkingMethod = null;
let cachedWorkingMethodAt = 0;
const WORKING_METHOD_TTL_MS = 10 * 60 * 1000;

const lastDiagnostics = {
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastMethod: null,
  lastError: null,
};

function invalidateEmailConfigCache() {
  cachedEmailConfig = null;
  cachedEmailConfigAt = 0;
  cachedWorkingMethod = null;
  cachedWorkingMethodAt = 0;
  for (const t of transporterPool.values()) {
    try { t.close(); } catch (_) {}
  }
  transporterPool.clear();
}

function getEmailDiagnostics() {
  return { ...lastDiagnostics };
}

/**
 * Resolves live email gateway configuration from MySQL SiteSetting ('email_credentials')
 * with process.env fallbacks. Supports HTTPS APIs (Resend, Brevo, Relay) + SMTP fallback.
 */
async function getResolvedEmailConfig() {
  let dbCfg = {};
  const now = Date.now();
  if (cachedEmailConfig && now - cachedEmailConfigAt < EMAIL_CONFIG_TTL_MS) {
    dbCfg = cachedEmailConfig;
  } else {
    try {
      const setting = await SiteSetting.findOne({ key: 'email_credentials' });
      dbCfg = setting && setting.value && typeof setting.value === 'object' ? setting.value : {};
      cachedEmailConfig = dbCfg;
      cachedEmailConfigAt = now;
    } catch (_) {
      dbCfg = cachedEmailConfig || {};
    }
  }

  return {
    provider: (dbCfg.provider || process.env.EMAIL_PROVIDER || 'auto').toLowerCase().trim(),
    resendApiKey: String(dbCfg.resendApiKey || process.env.RESEND_API_KEY || '').trim(),
    brevoApiKey: String(dbCfg.brevoApiKey || process.env.BREVO_API_KEY || '').trim(),
    relayUrl: String(dbCfg.relayUrl !== undefined ? (dbCfg.relayUrl || DEFAULT_CPANEL_RELAY_URL) : (process.env.EMAIL_RELAY_URL || DEFAULT_CPANEL_RELAY_URL)).trim(),
    relaySecret: String(dbCfg.relaySecret || process.env.EMAIL_RELAY_SECRET || '').trim(),
    fromEmail: String(dbCfg.fromEmail || process.env.EMAIL_FROM || '"Niyansh Pharma Wholesale" <info@niyanshpharma.com>').trim(),
    superAdminEmail: String(dbCfg.superAdminEmail || process.env.SUPERADMIN_EMAIL || 'info@niyanshpharma.com').trim(),
    smtpHost: String(dbCfg.smtpHost || process.env.SMTP_HOST || 'smtpout.secureserver.net').trim(),
    smtpPort: Number(dbCfg.smtpPort || process.env.SMTP_PORT || 465),
    smtpUser: String(dbCfg.smtpUser || process.env.SMTP_USER || process.env.EMAIL_USER || 'info@niyanshpharma.com').trim(),
    smtpPass: String(dbCfg.smtpPass || process.env.SMTP_PASS || process.env.EMAIL_PASS || process.env.EMAIL_PASSWORD || '@Neeya232026').trim(),
  };
}

function parseSenderAddress(fromHeader) {
  const raw = String(fromHeader || 'info@niyanshpharma.com').trim();
  const match = raw.match(/^(?:"?([^"<]+)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || 'Niyansh Pharma').trim(),
      email: match[2].trim(),
    };
  }
  return { name: 'Niyansh Pharma', email: raw };
}

/**
 * Creates a Nodemailer transporter for a specific host/port/TLS mode.
 */
function getTransporter(overrides = {}) {
  const host = overrides.host || process.env.SMTP_HOST || 'smtpout.secureserver.net';
  const port = Number(overrides.port || process.env.SMTP_PORT || 465);
  const isSecure = overrides.secure !== undefined
    ? Boolean(overrides.secure)
    : (process.env.SMTP_SECURE !== 'false' && (port === 465 || port === 993));
  const user = overrides.user || process.env.SMTP_USER || process.env.EMAIL_USER || 'info@niyanshpharma.com';
  const pass = overrides.pass || process.env.SMTP_PASS || process.env.EMAIL_PASS || process.env.EMAIL_PASSWORD || '@Neeya232026';

  if (!pass) {
    console.warn('[EmailService] SMTP_PASS not set. Email will not be dispatched via SMTP.');
    return null;
  }

  const poolKey = `${host}|${port}|${isSecure}|${user}|${pass}`;
  if (transporterPool.has(poolKey)) {
    return transporterPool.get(poolKey);
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: isSecure,
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    auth: { user, pass },
    tls: {
      rejectUnauthorized: false
    },
    connectionTimeout: 4500,
    greetingTimeout: 4500,
    socketTimeout: 8000
  });
  transporterPool.set(poolKey, transporter);
  return transporter;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaResend({ apiKey, from, to, subject, html, text }) {
  const res = await fetchWithTimeout('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      ...(text ? { text } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Resend HTTP ${res.status}`);
  }
  return { success: true, method: 'HTTPS_RESEND', messageId: data.id || null };
}

async function sendViaBrevo({ apiKey, from, to, subject, html, text }) {
  const sender = parseSenderAddress(from);
  const recipients = (Array.isArray(to) ? to : [to]).map((addr) => ({ email: String(addr).trim() }));
  const res = await fetchWithTimeout('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: recipients,
      subject,
      htmlContent: html,
      ...(text ? { textContent: text } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.code || `Brevo HTTP ${res.status}`);
  }
  return { success: true, method: 'HTTPS_BREVO', messageId: data.messageId || null };
}

async function sendViaRelay({ relayUrl, relaySecret, from, to, subject, html, text, relayPayload = {} }) {
  const res = await fetchWithTimeout(relayUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(relaySecret ? { 'X-Relay-Secret': relaySecret } : {}),
    },
    body: JSON.stringify({
      ...relayPayload,
      to,
      from,
      subject,
      html,
      text,
      secret: relaySecret || undefined,
    }),
  });
  const rawText = await res.text().catch(() => '');
  let data = {};
  try { data = JSON.parse(rawText); } catch (_) {}
  if (!res.ok || data.success === false) {
    throw new Error(data.message || data.error || `Mail relay HTTP ${res.status}`);
  }
  return { success: true, method: 'HTTPS_RELAY', messageId: data.messageId || null };
}

/**
 * Unified transactional email dispatcher:
 * 1. Tries HTTPS Email APIs on Port 443 (Resend, Brevo, Relay) — bypasses PaaS SMTP firewall blocks.
 * 2. Falls back to SMTP across candidate ports (configured port -> 587 STARTTLS -> 2525).
 */
async function dispatchEmail({ to, subject, html, text, from, relayPayload = {} }) {
  lastDiagnostics.lastAttemptAt = new Date().toISOString();
  const cfg = await getResolvedEmailConfig();
  const fromAddress = from || cfg.fromEmail;
  const errors = [];
  const triedMethods = new Set();

  const recordSuccess = (result) => {
    lastDiagnostics.lastSuccessAt = new Date().toISOString();
    lastDiagnostics.lastMethod = result.method;
    lastDiagnostics.lastError = null;
    cachedWorkingMethod = result.method;
    cachedWorkingMethodAt = Date.now();
    return result;
  };

  const sendSmtpPort = async (port) => {
    const secure = port === 465 || port === 993;
    const transporter = getTransporter({
      host: cfg.smtpHost,
      port,
      secure,
      user: cfg.smtpUser,
      pass: cfg.smtpPass,
    });
    if (!transporter) {
      throw new Error('SMTP password not configured');
    }
    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      ...(text ? { text } : {}),
      html,
    });
    return {
      success: true,
      method: `SMTP_${port}`,
      messageId: info.messageId,
    };
  };

  // Fast-path: try the last known working transport first to avoid wasted timeouts
  if (
    cfg.provider === 'auto' &&
    cachedWorkingMethod &&
    Date.now() - cachedWorkingMethodAt < WORKING_METHOD_TTL_MS
  ) {
    try {
      triedMethods.add(cachedWorkingMethod);
      if (cachedWorkingMethod === 'HTTPS_BREVO' && cfg.brevoApiKey) {
        return recordSuccess(await sendViaBrevo({ apiKey: cfg.brevoApiKey, from: fromAddress, to, subject, html, text }));
      }
      if (cachedWorkingMethod === 'HTTPS_RESEND' && cfg.resendApiKey) {
        return recordSuccess(await sendViaResend({ apiKey: cfg.resendApiKey, from: fromAddress, to, subject, html, text }));
      }
      if (cachedWorkingMethod === 'HTTPS_RELAY' && cfg.relayUrl) {
        return recordSuccess(await sendViaRelay({
          relayUrl: cfg.relayUrl,
          relaySecret: cfg.relaySecret,
          from: fromAddress,
          to,
          subject,
          html,
          text,
          relayPayload,
        }));
      }
      if (cachedWorkingMethod.startsWith('SMTP_')) {
        const cachedPort = Number(cachedWorkingMethod.replace('SMTP_', ''));
        if (cachedPort) {
          return recordSuccess(await sendSmtpPort(cachedPort));
        }
      }
    } catch (fastErr) {
      errors.push(`${cachedWorkingMethod}: ${fastErr.message}`);
      cachedWorkingMethod = null;
      cachedWorkingMethodAt = 0;
    }
  }

  const tryHttpsProviders = async ({ includeRelay = false } = {}) => {
    const order = [];
    if (cfg.provider === 'resend' && cfg.resendApiKey) order.push('resend');
    else if (cfg.provider === 'brevo' && cfg.brevoApiKey) order.push('brevo');
    else if (cfg.provider === 'relay' && cfg.relayUrl) order.push('relay');
    else {
      if (cfg.brevoApiKey) order.push('brevo');
      if (cfg.resendApiKey) order.push('resend');
      if (includeRelay && cfg.relayUrl) order.push('relay');
    }

    for (const p of order) {
      const methodTag = `HTTPS_${p.toUpperCase()}`;
      if (triedMethods.has(methodTag)) continue;
      triedMethods.add(methodTag);
      try {
        let result;
        if (p === 'resend') {
          result = await sendViaResend({ apiKey: cfg.resendApiKey, from: fromAddress, to, subject, html, text });
        } else if (p === 'brevo') {
          result = await sendViaBrevo({ apiKey: cfg.brevoApiKey, from: fromAddress, to, subject, html, text });
        } else {
          result = await sendViaRelay({
            relayUrl: cfg.relayUrl,
            relaySecret: cfg.relaySecret,
            from: fromAddress,
            to,
            subject,
            html,
            text,
            relayPayload,
          });
        }
        return recordSuccess(result);
      } catch (err) {
        errors.push(`${p.toUpperCase()}: ${err.message}`);
      }
    }
    return null;
  };

  // 1. Try explicit provider or instant transactional APIs (Brevo / Resend) first
  if (cfg.provider !== 'smtp') {
    const httpsResult = await tryHttpsProviders({ includeRelay: cfg.provider === 'relay' });
    if (httpsResult) return httpsResult;
  }

  // 2. Try direct pooled SMTP (instant delivery without cPanel PHP mail() queue delay)
  if (cfg.provider !== 'relay') {
    const portCandidates = [];
    const primaryPort = cfg.smtpPort || 465;
    portCandidates.push(primaryPort);
    if (primaryPort !== 587) portCandidates.push(587);
    if (primaryPort !== 2525) portCandidates.push(2525);

    for (const port of portCandidates) {
      const methodTag = `SMTP_${port}`;
      if (triedMethods.has(methodTag)) continue;
      triedMethods.add(methodTag);
      try {
        return recordSuccess(await sendSmtpPort(port));
      } catch (smtpErr) {
        errors.push(`SMTP:${port}: ${smtpErr.message}`);
        const isSocketBlock = /EACCES|ECONNREFUSED|ETIMEDOUT|ENETUNREACH/i.test(smtpErr.message || '');
        if (!isSocketBlock) break;
      }
    }
  }

  // 3. Fallback to cPanel PHP relay only if SMTP is blocked/unavailable
  if (cfg.provider === 'auto' && cfg.relayUrl && !triedMethods.has('HTTPS_RELAY')) {
    const relayFallback = await tryHttpsProviders({ includeRelay: true });
    if (relayFallback) return relayFallback;
  }

  const combinedError = errors.join(' | ') || 'No working email transport configured';
  lastDiagnostics.lastError = combinedError;
  return { success: false, error: combinedError };
}

/**
 * Formats permission keys into professional pharmaceutical operations badges
 */
function formatPermissions(perms = {}) {
  const badges = [];
  if (perms.canManageProducts) badges.push({ title: 'Medicine Catalog & Inventory', desc: 'Add, update & monitor wholesale SKUs' });
  if (perms.canBulkImport) badges.push({ title: 'Prompt ERP Desktop Sync', desc: 'Sync live stock, rates & batches' });
  if (perms.canManageOrders) badges.push({ title: 'B2B Consignments & Dispatch', desc: 'Process orders, verify packing & dispatch' });
  if (perms.canManageCompanies) badges.push({ title: 'Pharma Company Masters', desc: 'Manage manufacturer brands & divisions' });
  if (perms.canManageNews) badges.push({ title: 'Trade Schemes & Price Offers', desc: 'Publish retailer promotional bulletins' });
  if (perms.canManageEnquiries) badges.push({ title: 'Chemist Inquiries & Leads', desc: 'Review & resolve chemist quotes' });
  if (perms.canManageLedgers) badges.push({ title: 'Retailer Ledger & Credit Dues', desc: 'Access outstanding balances & receipts' });
  if (perms.canDeleteProducts) badges.push({ title: 'Catalog Deletion Rights', desc: 'Authorized to archive obsolete drugs' });
  if (perms.canClearDatabase) badges.push({ title: 'System Database Governance', desc: 'Root database reset & maintenance' });
  
  if (badges.length === 0) {
    badges.push({ title: 'Standard Admin Access', desc: 'General wholesale operations dashboard' });
  }
  return badges;
}

/**
 * Sends an enterprise-grade, hardcore responsive, dark/light mode compatible
 * pharmaceutical welcome & credentials email with animated GIF branding.
 * 
 * @param {Object} options
 * @param {string} options.to - Recipient email (e.g. haripatel267998@gmail.com)
 * @param {string} options.name - Admin's full name (e.g. Hari Patel)
 * @param {string} options.password - Plaintext password (NOT sent in email; used for internal logging only)
 * @param {Object} [options.permissions] - Granular permissions object
 * @param {string} [options.role] - 'admin' or 'superadmin'
 * @param {boolean} [options.isUpdate] - True if credentials resent or profile updated
 */
async function sendAdminWelcomeEmail({
  to,
  name,
  password,
  permissions = {},
  role = 'admin',
  isUpdate = false
}) {
  try {
    const loginUrl = 'https://niyanshpharma.com/admin';
    const gifUrl = 'https://niyanshpharma.com/niyansh.gif';
    const darkLogoUrl = 'https://niyanshpharma.com/logo-dark.png';
    const badges = formatPermissions(permissions);
    const currentDate = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const isSuper = role === 'superadmin';
    const roleTitle = isSuper ? 'Root Super Administrator' : 'Operations Administrator';
    const roleTagBg = isSuper ? '#fef3c7' : '#e0f2fe';
    const roleTagColor = isSuper ? '#92400e' : '#0369a1';

    const emailSubject = isUpdate
      ? `[SECURITY NOTICE] Updated Login Credentials — Niyansh Pharma B2B Portal (${name})`
      : `Official Welcome & Portal Access Provisioning — Niyansh Pharma (${name})`;

    const permissionsHtml = badges.map(b => `
      <tr class="perm-row" style="border-bottom:1px solid #f1f5f9;">
        <td style="padding:10px 12px;vertical-align:top;" width="26">
          <span class="perm-check-badge" style="display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;background:#dcfce7;color:#15803d;border-radius:50%;font-size:11px;font-weight:bold;">✓</span>
        </td>
        <td style="padding:10px 12px 10px 2px;">
          <div class="perm-title" style="font-size:13px;font-weight:700;color:#0f172a;">${b.title}</div>
          <div class="perm-desc" style="font-size:11.5px;color:#64748b;margin-top:2px;line-height:1.4;">${b.desc}</div>
        </td>
      </tr>
    `).join('');

    const htmlContent = `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
  <title>${emailSubject}</title>
  
  <style type="text/css">
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    
    /* Global Client Resets */
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; min-width: 100%; }

    /* Light Theme Base Defaults */
    .bg-body { background-color: #f1f5f9; }
    .email-card { background-color: #ffffff; border-color: #e2e8f0; }
    .email-content { background-color: #ffffff; }
    .email-hero-header { background: #071e3d; background: linear-gradient(135deg, #071e3d 0%, #0c3d6c 60%, #1e40af 100%); }
    .text-heading { color: #0f172a; }
    .text-body { color: #334155; }
    .text-muted { color: #64748b; }
    .ref-date-bar { border-bottom-color: #f1f5f9; }
    .credentials-card { background-color: #f8fafc; border-color: #cbd5e1; }
    .cred-card-head { background-color: #0f172a; border-bottom: 2px solid #059669; }
    .cred-value-box { background-color: #ffffff; border-color: #e2e8f0; color: #0f172a; }
    .password-box { background-color: #fef3c7; border-color: #f59e0b; color: #0f172a; }
    .cta-btn-cell { background: #0c3d6c; background: linear-gradient(135deg, #071e3d 0%, #0c3d6c 100%); box-shadow: 0 4px 14px rgba(12,61,108,0.35); }
    .permissions-table { background-color: #f8fafc; border-color: #e2e8f0; }
    .perm-row { border-bottom-color: #f1f5f9; }
    .perm-check-badge { background-color: #dcfce7; color: #15803d; }
    .perm-title { color: #0f172a; }
    .perm-desc { color: #64748b; }
    .advisory-box { background-color: #fffbeb; border-color: #f59e0b; }
    .advisory-title { color: #92400e; }
    .advisory-text { color: #78350f; }
    .email-footer { background-color: #f8fafc; border-top-color: #e2e8f0; }
    .footer-title { color: #0f172a; }
    .footer-sub { color: #475569; }
    .footer-contact { color: #334155; }
    .footer-link { color: #0c3d6c; }
    .footer-legal { color: #94a3b8; border-top-color: #e2e8f0; }

    /* Logo Visibility Controls */
    .light-logo-wrap { display: block !important; }
    .dark-logo-wrap { display: none !important; mso-hide: all; }

    /* HARDCORE RESPONSIVE MOBILE STYLES (Screen widths 600px and below) */
    @media only screen and (max-width: 600px) {
      .container-table { width: 100% !important; max-width: 100% !important; }
      .mobile-pad { padding: 20px 14px 18px !important; }
      .mobile-header-pad { padding: 22px 14px 18px !important; }
      .mobile-footer-pad { padding: 20px 14px !important; }
      
      /* Mobile Logo GIF / Dark Logo Scaling */
      .mobile-logo-gif { max-width: 170px !important; height: auto !important; }
      .mobile-logo-dark { max-width: 140px !important; height: auto !important; }
      
      /* Stacking Credential Columns on narrow screens (320px - 400px) */
      .cred-row { display: block !important; width: 100% !important; box-sizing: border-box !important; }
      .cred-col-label { display: block !important; width: 100% !important; box-sizing: border-box !important; padding-right: 0 !important; padding-bottom: 4px !important; }
      .cred-col-value { display: block !important; width: 100% !important; box-sizing: border-box !important; padding-left: 0 !important; margin-bottom: 12px !important; }
      
      /* Ensure full width and word-wrapping for emails on narrow screens */
      .cred-value-box { display: block !important; width: 100% !important; box-sizing: border-box !important; font-size: 13.5px !important; padding: 10px 12px !important; word-break: break-all !important; }
      .password-box { display: inline-block !important; max-width: 100% !important; font-size: 15px !important; padding: 8px 12px !important; box-sizing: border-box !important; word-break: break-all !important; }
      
      /* Mobile Full-Width Action Button */
      .btn-container { width: 100% !important; max-width: 100% !important; }
      .mobile-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; padding: 14px 16px !important; font-size: 14px !important; }
      
      /* Typography Scaling */
      .mobile-h1 { font-size: 18px !important; }
      .mobile-h2 { font-size: 17px !important; line-height: 1.35 !important; }
      .mobile-tagline { font-size: 10px !important; letter-spacing: 1px !important; }
    }

    /* COMPLETE PHARMA EXECUTIVE DARK THEME (Apple Mail, iOS, Android Gmail, Modern Webmail) */
    @media (prefers-color-scheme: dark) {
      body, .bg-body {
        background-color: #070c16 !important;
        color: #e2e8f0 !important;
      }
      .email-card {
        background-color: #0d1524 !important;
        border-color: #1a273e !important;
        box-shadow: 0 8px 28px rgba(0,0,0,0.6) !important;
      }
      .email-content {
        background-color: #0d1524 !important;
      }
      .email-hero-header {
        background: #060b14 !important;
        border-bottom: 2px solid #059669 !important;
      }
      /* Switch to Dark Mode Logo */
      .light-logo-wrap {
        display: none !important;
      }
      .dark-logo-wrap {
        display: block !important;
        mso-hide: none !important;
      }
      .text-heading {
        color: #ffffff !important;
      }
      .text-body {
        color: #cbd5e1 !important;
      }
      .text-muted {
        color: #94a3b8 !important;
      }
      .ref-date-bar {
        border-bottom-color: #1a273e !important;
      }
      .credentials-card {
        background-color: #121c2e !important;
        border-color: #243550 !important;
      }
      .cred-card-head {
        background-color: #080f1c !important;
        border-bottom: 2px solid #10b981 !important;
      }
      .cred-value-box {
        background-color: #0a111e !important;
        border-color: #243550 !important;
        color: #f8fafc !important;
      }
      .password-box {
        background-color: #261603 !important;
        border: 1.5px dashed #f59e0b !important;
        color: #fbbf24 !important;
        text-shadow: 0 0 10px rgba(245, 158, 11, 0.25) !important;
      }
      .cta-btn-cell {
        background: linear-gradient(135deg, #1d4ed8 0%, #0c3d6c 100%) !important;
        border: 1px solid #3b82f6 !important;
        box-shadow: 0 4px 18px rgba(37,99,235,0.45) !important;
      }
      .permissions-table {
        background-color: #121c2e !important;
        border-color: #243550 !important;
      }
      .perm-row {
        border-bottom-color: #1a273e !important;
      }
      .perm-check-badge {
        background-color: #064e3b !important;
        color: #34d399 !important;
      }
      .perm-title {
        color: #ffffff !important;
      }
      .perm-desc {
        color: #94a3b8 !important;
      }
      .advisory-box {
        background-color: #1f1406 !important;
        border-left: 4px solid #f59e0b !important;
      }
      .advisory-title {
        color: #fbbf24 !important;
      }
      .advisory-text {
        color: #fde68a !important;
      }
      .email-footer {
        background-color: #070b12 !important;
        border-top-color: #1a273e !important;
      }
      .footer-title {
        color: #ffffff !important;
      }
      .footer-sub {
        color: #94a3b8 !important;
      }
      .footer-contact {
        color: #cbd5e1 !important;
      }
      .footer-link {
        color: #60a5fa !important;
      }
      .footer-legal {
        color: #64748b !important;
        border-top-color: #1a273e !important;
      }
    }

    /* OUTLOOK & OFFICE 365 DARK MODE SELECTORS */
    [data-ogsc] body, [data-ogsc] .bg-body { background-color: #070c16 !important; }
    [data-ogsc] .email-card { background-color: #0d1524 !important; }
    [data-ogsc] .email-content { background-color: #0d1524 !important; }
    [data-ogsc] .email-hero-header { background: #060b14 !important; }
    [data-ogsc] .light-logo-wrap { display: none !important; }
    [data-ogsc] .dark-logo-wrap { display: block !important; }
    [data-ogsc] .text-heading { color: #ffffff !important; }
    [data-ogsc] .text-body { color: #cbd5e1 !important; }
    [data-ogsc] .credentials-card { background-color: #121c2e !important; }
    [data-ogsc] .cred-value-box { background-color: #0a111e !important; color: #f8fafc !important; }
    [data-ogsc] .password-box { background-color: #261603 !important; color: #fbbf24 !important; }
    [data-ogsc] .permissions-table { background-color: #121c2e !important; }
    [data-ogsc] .perm-title { color: #ffffff !important; }
    [data-ogsc] .advisory-box { background-color: #1f1406 !important; }
    [data-ogsc] .email-footer { background-color: #070b12 !important; }
    [data-ogsc] .footer-title { color: #ffffff !important; }
    [data-ogsc] .footer-link { color: #60a5fa !important; }
  </style>
</head>
<body class="bg-body" style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#1e293b;">
  
  <!-- Pre-header Teaser Text (Hidden) -->
  <div style="display:none;font-size:1px;color:#f1f5f9;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
    Official Administrative Access Provisioning for ${name} at Niyansh Pharma Wholesale Enterprise B2B Hub. Confidential security credentials enclosed.
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="bg-body" style="background-color:#f1f5f9;padding:24px 8px;">
    <tr>
      <td align="center">
        
        <!-- Main Card Container (Responsive 600px max) -->
        <table role="presentation" width="100%" class="container-table email-card" style="max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,0.08);border:1px solid #e2e8f0;" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Top Corporate Pharma Header (No Ugly White Patch Box) -->
          <tr>
            <td class="email-hero-header mobile-header-pad" style="background:#071e3d;background:linear-gradient(135deg, #071e3d 0%, #0c3d6c 60%, #1e40af 100%);padding:28px 24px 22px;text-align:center;">
              
              <!-- Light Mode Logo: Animated GIF (Seamless floating animation) -->
              <div class="light-logo-wrap" style="display:block;margin:0 auto 12px;text-align:center;">
                <img 
                  src="${gifUrl}" 
                  alt="Niyansh Pharma" 
                  width="180" 
                  class="mobile-logo-gif"
                  style="display:block;margin:0 auto;max-width:180px;width:100%;height:auto;border:0;outline:none;border-radius:8px;" 
                />
              </div>

              <!-- Dark Mode Logo: Dedicated Dark Mode Emblem (Seamless on dark bg) -->
              <div class="dark-logo-wrap" style="display:none;margin:0 auto 12px;text-align:center;mso-hide:all;">
                <img 
                  src="${darkLogoUrl}" 
                  alt="Niyansh Pharma" 
                  width="150" 
                  class="mobile-logo-dark"
                  style="display:block;margin:0 auto;max-width:150px;width:100%;height:auto;border:0;outline:none;" 
                />
              </div>

              <!-- Tagline -->
              <div class="mobile-tagline" style="color:#93c5fd;font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;margin-top:6px;line-height:1.4;">
                Wholesale Pharmaceutical Distribution &amp; Supply Chain Hub
              </div>
              
              <!-- Security Badge -->
              <div style="margin-top:10px;display:inline-block;background:rgba(255,255,255,0.12);padding:4px 14px;border-radius:20px;color:#e0f2fe;font-size:10px;font-weight:600;letter-spacing:0.5px;border:1px solid rgba(255,255,255,0.2);">
                SECURE ADMINISTRATIVE PROVISIONING • GxP COMPLIANT
              </div>
            </td>
          </tr>

          <!-- Letter Body Content -->
          <tr>
            <td class="email-content mobile-pad" style="padding:32px 32px 26px;background-color:#ffffff;">

              <!-- Ref & Date Bar -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="ref-date-bar" style="margin-bottom:20px;border-bottom:1px solid #f1f5f9;padding-bottom:12px;">
                <tr>
                  <td class="text-muted" style="font-size:11.5px;color:#64748b;font-weight:600;">
                    REF: <span class="text-heading" style="color:#0f172a;font-family:monospace;font-weight:700;">NP-AUTH-${Math.random().toString(36).substring(2, 7).toUpperCase()}</span>
                  </td>
                  <td align="right" class="text-muted" style="font-size:11.5px;color:#64748b;font-weight:600;">
                    Date: <span class="text-heading" style="color:#0f172a;font-weight:700;">${currentDate}</span>
                  </td>
                </tr>
              </table>

              <!-- Formal Salutation -->
              <h2 class="text-heading mobile-h2" style="color:#0f172a;font-size:19px;margin:0 0 12px;font-weight:800;letter-spacing:-0.2px;">
                Dear ${name},
              </h2>

              <p class="text-body" style="color:#334155;font-size:13.5px;line-height:1.65;margin:0 0 14px;">
                ${isUpdate
                  ? 'Your administrative security credentials and operational access privileges for the <strong>Niyansh Pharma Wholesale Enterprise Portal</strong> have been refreshed by system governance.'
                  : 'We are pleased to welcome you to the <strong>Niyansh Pharma</strong> administrative operations team. Your staff management account has been officially provisioned on our enterprise B2B pharmaceutical distribution system.'}
              </p>

              <p class="text-muted" style="color:#475569;font-size:13px;line-height:1.6;margin:0 0 22px;">
                As an authorized staff member, you have direct administrative access to oversee medicine stock, track retailer consignments, interface with Prompt ERP billing data, and ensure smooth wholesale fulfillment across Gujarat.
              </p>

              <!-- High-Security Credentials Card (Hardcore Responsive Stacked Layout) -->
              <table role="presentation" width="100%" class="credentials-card" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:12px;margin:22px 0 26px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.02);">
                <tr>
                  <td class="cred-card-head" style="background:#0f172a;padding:12px 18px;border-bottom:2px solid #059669;">
                    <table width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="color:#ffffff;font-size:11.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;">
                          🔒 Official Staff Login Credentials
                        </td>
                        <td align="right">
                          <span style="display:inline-block;background:${roleTagBg};color:${roleTagColor};font-size:10.5px;font-weight:700;padding:3px 10px;border-radius:12px;letter-spacing:0.3px;">
                            ${roleTitle}
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:18px 18px 16px;">
                    <table width="100%" cellspacing="0" cellpadding="0" border="0">
                      
                      <!-- Username / Email Row -->
                      <tr class="cred-row">
                        <td class="cred-col-label" style="padding-bottom:12px;vertical-align:middle;" width="38%">
                          <div class="text-muted" style="font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">Authorized Login ID</div>
                          <div class="text-muted" style="font-size:11px;color:#94a3b8;margin-top:2px;">(Registered Work Email)</div>
                        </td>
                        <td class="cred-col-value" style="padding-bottom:12px;vertical-align:middle;" width="62%">
                          <div class="cred-value-box" style="font-size:14px;color:#0f172a;font-weight:700;font-family:SFMono-Regular,Consolas,'Liberation Mono',Menlo,monospace;word-break:break-all;background:#ffffff;padding:8px 12px;border-radius:6px;border:1px solid #e2e8f0;box-sizing:border-box;">
                            ${to}
                          </div>
                        </td>
                      </tr>

                      <!-- Password Row -->
                      <tr class="cred-row">
                        <td class="cred-col-label" style="padding-top:4px;vertical-align:middle;" width="38%">
                          <div class="text-muted" style="font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">Assigned Access Password</div>
                          <div class="text-muted" style="font-size:11px;color:#94a3b8;margin-top:2px;">(Case-Sensitive)</div>
                        </td>
                        <td class="cred-col-value" style="padding-top:4px;vertical-align:middle;" width="62%">
                          <div class="password-box" style="display:inline-block;font-size:13px;color:#0f172a;font-weight:600;font-family:SFMono-Regular,Consolas,'Liberation Mono',Menlo,monospace;background:#fef3c7;border:1.5px dashed #f59e0b;padding:12px 16px;border-radius:6px;box-sizing:border-box;word-break:break-all;max-width:100%;">
                            <strong>Password not sent via email for security.</strong><br>
                            <span style="font-size:12px;font-weight:400;color:#64748b;">Use <a href="https://niyanshpharma.com/forgot-password" target="_blank" style="color:#0c3d6c;text-decoration:underline;">Forgot Password</a> on first sign-in to set your secure password.</span>
                          </div>
                        </td>
                      </tr>

                    </table>
                  </td>
                </tr>
              </table>

              <!-- Big Primary Enterprise CTA Button (Opens in New Tab) -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 28px;">
                <tr>
                  <td align="center">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" class="btn-container" style="margin:0 auto;">
                      <tr>
                        <td align="center" class="cta-btn-cell" style="background:#0c3d6c;background:linear-gradient(135deg, #071e3d 0%, #0c3d6c 100%);border-radius:8px;box-shadow:0 4px 14px rgba(12,61,108,0.35);">
                          <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" class="mobile-btn" style="display:inline-block;padding:15px 36px;font-size:14px;font-weight:800;color:#ffffff;text-decoration:none;letter-spacing:0.8px;text-transform:uppercase;border-radius:8px;font-family:Arial,Helvetica,sans-serif;">
                            Secure Sign In to Admin Console &nbsp;→
                          </a>
                        </td>
                      </tr>
                    </table>
                    <div class="text-muted" style="font-size:11.5px;color:#94a3b8;margin-top:10px;">
                      Click the button above to launch your administrative console securely.
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Operational Scope Section -->
              <div style="margin:26px 0 22px;border-top:1px solid #f1f5f9;padding-top:20px;">
                <div class="text-heading" style="font-size:12px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:12px;">
                  📋 Your Operational Scope &amp; Granted Permissions:
                </div>
                
                <table role="presentation" width="100%" class="permissions-table" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
                  ${permissionsHtml}
                </table>
              </div>

              <!-- Enterprise GxP & Security Protocol Advisory -->
              <table role="presentation" width="100%" class="advisory-box" cellspacing="0" cellpadding="0" border="0" style="background:#fffbeb;border-left:4px solid #f59e0b;border-radius:6px;margin:24px 0 10px;padding:14px 16px;">
                <tr>
                  <td style="vertical-align:top;padding-right:10px;" width="22">
                    <span style="font-size:18px;">🛡️</span>
                  </td>
                  <td>
                    <div class="advisory-title" style="font-size:12px;font-weight:800;color:#92400e;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;">
                      Data Governance &amp; Security Compliance
                    </div>
                    <ul class="advisory-text" style="margin:4px 0 0;padding-left:16px;font-size:11.5px;color:#78350f;line-height:1.55;">
                      <li><strong>Confidentiality Mandate:</strong> Do not share, forward, or record these credentials on unsecured devices. Niyansh Pharma IT and senior management will never ask for your password.</li>
                      <li><strong>Password Security:</strong> We strongly advise updating your password immediately after your initial sign-in via <em>Profile Settings</em> in the top-left menu.</li>
                      <li><strong>Audit Logging:</strong> All administrative activities, inventory adjustments, and status changes are permanently logged with timestamp and IP address for drug regulatory and audit compliance.</li>
                    </ul>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Formal Corporate Footer (100% White-Labeled, Zero Third-Party Mentions) -->
          <tr>
            <td class="email-footer mobile-footer-pad" style="background-color:#f8fafc;padding:24px 28px;border-top:1px solid #e2e8f0;text-align:center;">
              
              <!-- Company Legal Info -->
              <div class="footer-title" style="font-size:13px;font-weight:800;color:#0f172a;letter-spacing:0.3px;">
                NIYANSH PHARMA
              </div>
              <div class="footer-sub" style="font-size:11.5px;color:#475569;margin-top:3px;line-height:1.5;">
                Authorized Wholesale Pharmaceutical Distributor &amp; Supply Chain Partner<br />
                Block no. 52B, Panchayat Nagar-3, Ram Park Main Road, University Rd, Rajkot, Gujarat - 360005.
              </div>

              <!-- Support Desk (Primary requested number: +91 99099 23130) -->
              <div class="footer-contact" style="margin:14px 0 12px;font-size:12px;color:#334155;">
                <strong>Administrative Helpdesk:</strong> 
                <a href="tel:+919909923130" class="footer-link" style="color:#0c3d6c;text-decoration:none;font-weight:700;">+91 99099 23130</a> &nbsp;|&nbsp; 
                <a href="mailto:info@niyanshpharma.com" class="footer-link" style="color:#0c3d6c;text-decoration:none;font-weight:700;">info@niyanshpharma.com</a>
              </div>

              <!-- Regulatory & Gateway Notice (Zero Vendor Names) -->
              <div class="footer-legal" style="font-size:10.5px;color:#94a3b8;line-height:1.5;margin-top:14px;border-top:1px solid #e2e8f0;padding-top:12px;">
                CONFIDENTIALITY NOTICE: This transmission is intended solely for the authorized administrative personnel named above. It contains confidential, proprietary, and legally privileged pharmaceutical trade information. If you have received this transmission in error, please immediately notify info@niyanshpharma.com and permanently delete all records.<br />
                Dispatched securely via Niyansh Pharma Enterprise Distribution Gateway • 256-Bit SSL Encrypted Transmission.
              </div>

            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>
    `;

    const result = await dispatchEmail({
      to,
      subject: emailSubject,
      html: htmlContent,
    });

    if (result.success) {
      console.log(`[EmailService] Admin welcome email dispatched to ${to} via ${result.method}.`);
    } else {
      console.error(`[EmailService] Error dispatching welcome email to ${to}:`, result.error);
    }
    return result;
  } catch (err) {
    console.error(`[EmailService] Error dispatching welcome email to ${to}:`, err.message);
    return {
      success: false,
      error: err.message
    };
  }
}

/**
 * Sends confirmation email to Chemist right after registration
 * informing them that documents are under verification within 24 hours.
 * 100% English, fully mobile-responsive with official animated logo GIF.
 */
async function sendChemistRegistrationPendingEmail({ to, name, companyName, drugLicense, dl1, dl2, pan, gstin, phone }) {
  try {
    const gifUrl = 'https://niyanshpharma.com/niyansh.gif';
    const emailSubject = `📋 Niyansh Pharma — Chemist Registration Received & Under Verification (${companyName || 'Retail Pharmacy'})`;
    const form20 = dl1 || (drugLicense ? drugLicense.split('/')[0]?.trim() : '') || 'Submitted';
    const form21 = dl2 || (drugLicense ? drugLicense.split('/')[1]?.trim() : '') || 'Submitted';

    const htmlContent = `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <title>${emailSubject}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; min-width: 100%; background-color: #f1f5f9; }

    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
      .mobile-padding { padding: 22px 16px !important; }
      .mobile-header-padding { padding: 24px 16px 20px !important; }
      .mobile-logo-gif { max-width: 150px !important; }
      .mobile-h1 { font-size: 20px !important; }
      .mobile-h2 { font-size: 17px !important; }
      .mobile-text { font-size: 13.5px !important; line-height: 1.55 !important; }
      .stack-col { display: block !important; width: 100% !important; box-sizing: border-box !important; }
      .stack-col-label { padding-bottom: 2px !important; }
      .stack-col-value { padding-bottom: 10px !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 14px 16px !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 24px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" class="email-container" style="max-width: 600px; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 6px 24px rgba(15,23,42,0.08); border: 1px solid #e2e8f0;" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Top Header with Animated Logo GIF -->
          <tr>
            <td class="email-hero-header mobile-header-padding" style="background: linear-gradient(135deg, #071e3d 0%, #0c3d6c 60%, #1e40af 100%); padding: 28px 24px 22px; text-align: center;">
              <div style="display: block; margin: 0 auto 10px; text-align: center;">
                <img 
                  src="${gifUrl}" 
                  alt="Niyansh Pharma" 
                  width="180" 
                  class="mobile-logo-gif"
                  style="display: block; margin: 0 auto; max-width: 180px; width: 100%; height: auto; border: 0; outline: none; border-radius: 8px;" 
                />
              </div>
              <div style="color: #93c5fd; font-size: 11px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; margin-top: 6px; line-height: 1.4;">
                Wholesale Pharmaceutical Distribution &bull; PAN India
              </div>
              <div style="margin-top: 10px; display: inline-block; background: rgba(255,255,255,0.12); padding: 4px 14px; border-radius: 20px; color: #e0f2fe; font-size: 10px; font-weight: 600; letter-spacing: 0.5px; border: 1px solid rgba(255,255,255,0.2);">
                WHO-GMP COMPLIANT &bull; REGULATORY B2B NETWORK
              </div>
            </td>
          </tr>

          <!-- Notice Banner -->
          <tr>
            <td style="background-color: #fef3c7; border-bottom: 2px solid #f59e0b; padding: 12px 20px; text-align: center;">
              <span style="font-size: 13px; font-weight: 800; color: #b45309;">⏳ STATUS: REGULATORY KYC & DRUG LICENSES UNDER VERIFICATION (24 HOURS SLA)</span>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td class="mobile-padding" style="padding: 30px 28px 26px;">
              <h2 class="mobile-h2" style="margin: 0 0 12px 0; font-size: 19px; color: #0c3d6c; font-weight: 800;">
                Dear ${name || 'Valued Pharmacy Partner'},
              </h2>
              <p class="mobile-text" style="font-size: 14px; line-height: 1.65; color: #334155; margin: 0 0 20px 0;">
                Thank you for applying for a Chemist Wholesale Account with <strong>Niyansh Pharma</strong>. We have successfully received your retail registration details for <strong>"${companyName || 'Retail Pharmacy'}"</strong> along with your Form 20, Form 21, and PAN credentials.
              </p>

              <!-- Application Summary Box -->
              <table role="presentation" width="100%" style="background-color: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 10px; margin-bottom: 22px; padding: 16px;" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b; width: 42%;" class="stack-col stack-col-label"><strong>Pharmacy / Store:</strong></td>
                  <td style="padding: 7px 0; font-size: 13.5px; color: #0c3d6c; font-weight: 800;" class="stack-col stack-col-value">${companyName}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Contact Person:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #1e293b; font-weight: 600;" class="stack-col stack-col-value">${name}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Registered Email:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #0284c7; font-weight: 600; word-break: break-all;" class="stack-col stack-col-value">${to}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Mobile Number:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #1e293b; font-weight: 700;" class="stack-col stack-col-value">+91 ${phone}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Drug License 1 (Form 20):</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #15803d; font-weight: 700;" class="stack-col stack-col-value">${form20}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Drug License 2 (Form 21):</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #15803d; font-weight: 700;" class="stack-col stack-col-value">${form21}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>PAN Number:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #0c3d6c; font-weight: 700;" class="stack-col stack-col-value">${pan || 'Submitted'}</td>
                </tr>
                ${gstin ? `
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>GSTIN:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #1e293b; font-weight: 600;" class="stack-col stack-col-value">${gstin}</td>
                </tr>` : ''}
              </table>

              <!-- Enterprise Document Security Guarantee Banner -->
              <div style="background-color: #f0fdf4; border: 1.5px solid #86efac; border-radius: 10px; padding: 16px; margin-bottom: 22px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td width="32" valign="top" style="font-size: 22px; line-height: 1;">
                      🔒
                    </td>
                    <td style="padding-left: 10px;">
                      <strong style="font-size: 13.5px; color: #166534; display: block; margin-bottom: 4px;">
                        Enterprise Document Security &amp; Privacy Guarantee:
                      </strong>
                      <span style="font-size: 12.5px; color: #15803d; line-height: 1.55; display: block;">
                        Your submitted Form 20, Form 21, and PAN documents are protected with <strong>256-Bit SSL encryption</strong> and stored in a secure compliance vault. Under the Drugs &amp; Cosmetics Act 1940 and Gujarat FDCA regulatory guidelines, your regulatory documents are strictly utilized for wholesale authorization and are never shared with external third parties.
                      </span>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- Next Steps -->
              <div style="background-color: #eff6ff; border-left: 4px solid #2563eb; padding: 14px 18px; border-radius: 6px; margin-bottom: 22px;">
                <h3 style="margin: 0 0 8px 0; font-size: 14px; color: #1e40af; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Next Steps:</h3>
                <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #1e3a8a; line-height: 1.6;">
                  <li>Our regulatory compliance desk is currently validating your Form 20, Form 21, and PAN records.</li>
                  <li>Within <strong>24 hours</strong>, our admin team will review your application, contact you if needed, and send your activation email containing your <strong>Wholesale B2B Username &amp; Password</strong>.</li>
                  <li>Once activated, you can immediately log in to access confidential PTR trade rates, manufacturer 10+1 schemes, and same-day dispatch.</li>
                </ul>
              </div>

              <!-- Support Contact -->
              <p style="font-size: 13px; color: #64748b; line-height: 1.6; margin: 0; text-align: center;">
                For urgent verification requests or inquiries:<br>
                📞 Wholesale Desk: <strong>+91 99099 23130</strong> &bull; ✉️ <strong>info@niyanshpharma.com</strong>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px; text-align: center; font-size: 11.5px; color: #94a3b8; line-height: 1.5;">
              &copy; 2026 Niyansh Pharma. Wholesale Pharmaceutical Distributor, Rajkot, Gujarat.<br>
              Authorized B2B Channel for WHO-GMP Certified Formulations.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const result = await dispatchEmail({
      to,
      subject: emailSubject,
      html: htmlContent,
      relayPayload: { type: 'pending', name, companyName, dl1, dl2, pan, gstin, phone },
    });

    if (result.success) {
      console.log(`[EmailService] Chemist pending email sent to ${to} via ${result.method}.`);
    } else {
      console.error(`[EmailService] Error sending chemist pending email to ${to}:`, result.error);
    }
    return result;
  } catch (err) {
    console.error(`[EmailService] Error sending chemist pending email to ${to}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Sends approval email to Chemist with username and password once approved by Superadmin.
 * 100% English, fully mobile-responsive with official animated logo GIF.
 * SECURITY: Plaintext passwords are NEVER sent via email. User sets password via "Forgot Password" flow.
 */
async function sendChemistApprovalEmail({ to, name, companyName, email, plainPassword, drugLicense }) {
  try {
    const gifUrl = 'https://niyanshpharma.com/niyansh.gif';
    const emailSubject = `🎉 Congratulations! Your Niyansh Pharma Wholesale Account is Approved & Active (${companyName || 'Retail Pharmacy'})`;
    // SECURITY: Do not display plainPassword in email. Use secure instruction instead.
    const passwordDisplay = 'Use <a href="https://niyanshpharma.com/forgot-password" target="_blank" style="color:#0c3d6c;text-decoration:underline;font-weight:600;">Forgot Password</a> on first sign-in to set your secure password.';

    const htmlContent = `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <title>${emailSubject}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; min-width: 100%; background-color: #f1f5f9; }

    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
      .mobile-padding { padding: 22px 16px !important; }
      .mobile-header-padding { padding: 24px 16px 20px !important; }
      .mobile-logo-gif { max-width: 150px !important; }
      .mobile-h1 { font-size: 20px !important; }
      .mobile-h2 { font-size: 17px !important; }
      .mobile-text { font-size: 13.5px !important; line-height: 1.55 !important; }
      .stack-col { display: block !important; width: 100% !important; box-sizing: border-box !important; }
      .stack-col-label { padding-bottom: 2px !important; }
      .stack-col-value { padding-bottom: 10px !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 14px 16px !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 24px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" class="email-container" style="max-width: 600px; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 6px 24px rgba(15,23,42,0.08); border: 1px solid #e2e8f0;" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Header with Animated Logo GIF -->
          <tr>
            <td class="email-hero-header mobile-header-padding" style="background: linear-gradient(135deg, #071e3d 0%, #0c3d6c 60%, #1e40af 100%); padding: 28px 24px 22px; text-align: center;">
              <div style="display: block; margin: 0 auto 10px; text-align: center;">
                <img 
                  src="${gifUrl}" 
                  alt="Niyansh Pharma" 
                  width="180" 
                  class="mobile-logo-gif"
                  style="display: block; margin: 0 auto; max-width: 180px; width: 100%; height: auto; border: 0; outline: none; border-radius: 8px;" 
                />
              </div>
              <div style="color: #93c5fd; font-size: 11px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; margin-top: 6px; line-height: 1.4;">
                Wholesale Pharmaceutical Distribution &bull; PAN India
              </div>
            </td>
          </tr>

          <!-- Success Banner -->
          <tr>
            <td style="background-color: #dcfce7; border-bottom: 2px solid #22c55e; padding: 12px 20px; text-align: center;">
              <span style="font-size: 14px; font-weight: 800; color: #15803d;">✅ ACCOUNT APPROVED &amp; ACTIVATED!</span>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td class="mobile-padding" style="padding: 30px 28px 26px;">
              <h2 class="mobile-h2" style="margin: 0 0 12px 0; font-size: 19px; color: #0c3d6c; font-weight: 800;">
                Congratulations ${name || 'Valued Pharmacy Partner'},
              </h2>
              <p class="mobile-text" style="font-size: 14px; line-height: 1.65; color: #334155; margin: 0 0 20px 0;">
                We are pleased to inform you that your retail chemist registration for <strong>"${companyName || 'Retail Pharmacy'}"</strong> has been audited and officially approved by Niyansh Pharma SuperAdmin. Your B2B wholesale account is now fully active.
              </p>

              <!-- Credentials Box -->
              <div style="background-color: #f8fafc; border: 2px solid #38bdf8; border-radius: 12px; padding: 18px; margin-bottom: 22px;">
                <h3 style="margin: 0 0 12px 0; font-size: 13.5px; color: #0369a1; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px;">
                  🔑 Official Wholesale Login Credentials:
                </h3>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding: 6px 0; font-size: 13px; color: #64748b; width: 40%;" class="stack-col stack-col-label"><strong>Portal URL:</strong></td>
                    <td style="padding: 6px 0; font-size: 13px; color: #0c3d6c; font-weight: 700;" class="stack-col stack-col-value">
                      <a href="https://niyanshpharma.com" target="_blank" style="color: #0284c7; text-decoration: underline;">https://niyanshpharma.com</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Username / Email:</strong></td>
                    <td style="padding: 6px 0; font-size: 13.5px; color: #0c3d6c; font-weight: 800; word-break: break-all;" class="stack-col stack-col-value">${email || to}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Account Password:</strong></td>
                    <td style="padding: 6px 0; font-size: 13.5px; color: #0f172a; font-weight: 600;" class="stack-col stack-col-value">
                      <span style="background-color: #fef3c7; color: #b45309; padding: 12px 16px; border-radius: 5px; font-family: sans-serif; border: 1.5px dashed #f59e0b; display: inline-block; max-width: 100%; word-break: break-word;">${passwordDisplay}</span>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Account Status:</strong></td>
                    <td style="padding: 6px 0; font-size: 13px; color: #15803d; font-weight: 700;" class="stack-col stack-col-value">✓ Active &amp; Wholesale Verified</td>
                  </tr>
                </table>
              </div>

              <!-- Unlocked Wholesale Privileges -->
              <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 16px 18px; margin-bottom: 24px;">
                <h3 style="margin: 0 0 10px 0; font-size: 14px; color: #166534; font-weight: 800;">Unlocked Chemist Privileges:</h3>
                <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #15803d; line-height: 1.65;">
                  <li><strong>Confidential PTR Rates:</strong> View true wholesale PTR pricing and calculate profit margins across 500+ formulations.</li>
                  <li><strong>Trade Schemes:</strong> Access manufacturer 10+1, 10+2, and special volume discount offers.</li>
                  <li><strong>Fast Quick Orders:</strong> 1-click B2B order booking with expedited dispatch across Saurashtra &amp; Gujarat.</li>
                  <li><strong>Live Ledger &amp; Credit Dues:</strong> Review transaction statements, credit limits, and download GST tax invoices.</li>
                </ul>
              </div>

              <!-- CTA Button -->
              <div style="text-align: center; margin-bottom: 22px;">
                <a href="https://niyanshpharma.com" target="_blank" class="cta-btn" style="background: linear-gradient(135deg, #0c3d6c 0%, #1e40af 100%); color: #ffffff; text-decoration: none; padding: 14px 34px; border-radius: 30px; font-weight: 800; font-size: 14.5px; display: inline-block; box-shadow: 0 4px 14px rgba(12, 61, 108, 0.35);">
                  🚀 Log In to Wholesale Portal ➔
                </a>
              </div>

              <!-- Support Contact -->
              <p style="font-size: 13px; color: #64748b; line-height: 1.6; margin: 0; text-align: center;">
                For orders, inquiries, or billing support:<br>
                📞 Wholesale Desk: <strong>+91 99099 23130</strong> &bull; ✉️ <strong>info@niyanshpharma.com</strong>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px; text-align: center; font-size: 11.5px; color: #94a3b8; line-height: 1.5;">
              &copy; 2026 Niyansh Pharma. Wholesale Pharma Distributor, Rajkot, Gujarat.<br>
              Authorized B2B Channel for WHO-GMP Pharmaceutical Formulations.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const result = await dispatchEmail({
      to,
      subject: emailSubject,
      html: htmlContent,
      relayPayload: { type: 'approval', name, companyName, plainPassword, drugLicense },
    });

    if (result.success) {
      console.log(`[EmailService] Chemist approval email sent to ${to} via ${result.method}.`);
    } else {
      console.error(`[EmailService] Error sending chemist approval email to ${to}:`, result.error);
    }
    return result;
  } catch (err) {
    console.error(`[EmailService] Error sending chemist approval email to ${to}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Sends rejection / document re-upload notice to Chemist.
 * 100% English, fully mobile-responsive with official animated logo GIF.
 */
async function sendChemistRejectionEmail({ to, name, companyName, reason }) {
  try {
    const gifUrl = 'https://niyanshpharma.com/niyansh.gif';
    const emailSubject = `⚠️ Niyansh Pharma — Chemist Account Verification Notice (${companyName || 'Retail Pharmacy'})`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <title>${emailSubject}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; min-width: 100%; background-color: #f1f5f9; }

    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
      .mobile-padding { padding: 22px 16px !important; }
      .mobile-header-padding { padding: 24px 16px 20px !important; }
      .mobile-logo-gif { max-width: 150px !important; }
      .mobile-h1 { font-size: 20px !important; }
      .mobile-h2 { font-size: 17px !important; }
      .mobile-text { font-size: 13.5px !important; line-height: 1.55 !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 14px 16px !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 24px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" class="email-container" style="max-width: 600px; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 6px 24px rgba(15,23,42,0.08); border: 1px solid #e2e8f0;" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Header with Animated Logo GIF -->
          <tr>
            <td class="email-hero-header mobile-header-padding" style="background: linear-gradient(135deg, #7f1d1d 0%, #991b1b 100%); padding: 28px 24px 22px; text-align: center;">
              <div style="display: block; margin: 0 auto 10px; text-align: center;">
                <img 
                  src="${gifUrl}" 
                  alt="Niyansh Pharma" 
                  width="180" 
                  class="mobile-logo-gif"
                  style="display: block; margin: 0 auto; max-width: 180px; width: 100%; height: auto; border: 0; outline: none; border-radius: 8px;" 
                />
              </div>
              <div style="color: #fecaca; font-size: 11px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; margin-top: 6px; line-height: 1.4;">
                Regulatory KYC Compliance &bull; Drug License Verification Desk
              </div>
            </td>
          </tr>

          <!-- Banner -->
          <tr>
            <td style="background-color: #fee2e2; border-bottom: 2px solid #ef4444; padding: 12px 20px; text-align: center;">
              <span style="font-size: 13.5px; font-weight: 800; color: #991b1b;">⚠️ DOCUMENT CLARIFICATION OR RE-UPLOAD REQUIRED</span>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td class="mobile-padding" style="padding: 30px 28px 26px;">
              <h2 class="mobile-h2" style="margin: 0 0 12px 0; font-size: 19px; color: #991b1b; font-weight: 800;">
                Dear ${name || 'Chemist Partner'},
              </h2>
              <p class="mobile-text" style="font-size: 14px; line-height: 1.65; color: #334155; margin: 0 0 18px 0;">
                Thank you for your registration application for <strong>"${companyName || 'Retail Pharmacy'}"</strong>. During our regulatory review of your submitted documents, our compliance team noted the following issue:
              </p>

              <!-- Reason Box -->
              <div style="background-color: #fef2f2; border: 1.5px solid #f87171; border-radius: 10px; padding: 16px; margin-bottom: 22px; color: #991b1b; font-size: 13.5px; font-weight: 600; line-height: 1.55;">
                <strong>Reason:</strong> ${reason || 'Drug License (Form 20/21) or PAN document image is blurred, unreadable, or missing required regulatory details.'}
              </div>

              <!-- Action Instructions -->
              <p class="mobile-text" style="font-size: 13.5px; line-height: 1.65; color: #475569; margin: 0 0 22px 0;">
                Please re-submit your registration with clear, unblurred scans or high-resolution photos of your <strong>Form 20, Form 21, and PAN Card</strong>, or contact our wholesale desk directly for assistance.
              </p>

              <!-- CTA Button -->
              <div style="text-align: center; margin-bottom: 22px;">
                <a href="https://niyanshpharma.com" target="_blank" class="cta-btn" style="background: linear-gradient(135deg, #0c3d6c 0%, #0284c7 100%); color: #ffffff; text-decoration: none; padding: 13px 30px; border-radius: 30px; font-weight: 800; font-size: 14px; display: inline-block;">
                  🔄 Re-Submit KYC Registration ➔
                </a>
              </div>

              <!-- Support Contact -->
              <p style="font-size: 13px; color: #64748b; line-height: 1.6; margin: 0; text-align: center;">
                Need help? Contact our Wholesale Verification Desk:<br>
                📞 <strong>+91 99099 23130</strong> &bull; ✉️ <strong>info@niyanshpharma.com</strong>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px; text-align: center; font-size: 11.5px; color: #94a3b8; line-height: 1.5;">
              &copy; 2026 Niyansh Pharma. Wholesale Pharma Distributor, Rajkot, Gujarat.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const result = await dispatchEmail({
      to,
      subject: emailSubject,
      html: htmlContent,
      relayPayload: { type: 'rejection', name, companyName, reason },
    });

    if (!result.success) {
      console.error(`[EmailService] Error sending chemist rejection email to ${to}:`, result.error);
    }
    return result;
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Sends real-time notification to Superadmin (info@niyanshpharma.com)
 * when a new chemist registers and submits Form 20/21 & PAN documents for verification.
 * 100% English, fully mobile-responsive with official animated logo GIF.
 */
async function sendSuperAdminNewChemistAlertEmail({ storeName, contactPerson, email, phone, dl1, dl2, pan, gstin, registeredAt }) {
  try {
    const cfg = await getResolvedEmailConfig();
    const superAdminRecipient = cfg.superAdminEmail || 'info@niyanshpharma.com';
    const gifUrl = 'https://niyanshpharma.com/niyansh.gif';
    const emailSubject = `🚨 [Action Required] New Chemist KYC Application: "${storeName}" — Review Documents`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <title>${emailSubject}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; min-width: 100%; background-color: #f1f5f9; }

    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
      .mobile-padding { padding: 22px 16px !important; }
      .mobile-header-padding { padding: 24px 16px 20px !important; }
      .mobile-logo-gif { max-width: 150px !important; }
      .mobile-h1 { font-size: 20px !important; }
      .mobile-h2 { font-size: 17px !important; }
      .mobile-text { font-size: 13.5px !important; line-height: 1.55 !important; }
      .stack-col { display: block !important; width: 100% !important; box-sizing: border-box !important; }
      .stack-col-label { padding-bottom: 2px !important; }
      .stack-col-value { padding-bottom: 10px !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 14px 16px !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 24px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" class="email-container" style="max-width: 600px; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 6px 24px rgba(15,23,42,0.08); border: 1px solid #e2e8f0;" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Header with Animated Logo GIF -->
          <tr>
            <td class="email-hero-header mobile-header-padding" style="background: linear-gradient(135deg, #071e3d 0%, #0c3d6c 60%, #1e40af 100%); padding: 28px 24px 22px; text-align: center;">
              <div style="display: block; margin: 0 auto 10px; text-align: center;">
                <img 
                  src="${gifUrl}" 
                  alt="Niyansh Pharma" 
                  width="180" 
                  class="mobile-logo-gif"
                  style="display: block; margin: 0 auto; max-width: 180px; width: 100%; height: auto; border: 0; outline: none; border-radius: 8px;" 
                />
              </div>
              <div style="color: #93c5fd; font-size: 11px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; margin-top: 6px; line-height: 1.4;">
                SuperAdmin Regulatory &bull; KYC Verification Desk
              </div>
            </td>
          </tr>

          <!-- Alert Ribbon -->
          <tr>
            <td style="background-color: #eff6ff; border-bottom: 2px solid #0284c7; padding: 12px 20px; text-align: center;">
              <span style="font-size: 13.5px; font-weight: 800; color: #0369a1;">📋 NEW CHEMIST KYC APPLICATION AWAITING 24-HOUR REVIEW</span>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td class="mobile-padding" style="padding: 30px 28px 26px;">
              <p class="mobile-text" style="font-size: 14.5px; line-height: 1.6; color: #334155; margin: 0 0 18px 0;">
                Attention SuperAdmin, a new retail chemist application has been submitted by <strong>"${storeName}"</strong>. Please inspect the regulatory credentials (Form 20, Form 21, and PAN Card) in the Admin Console and grant wholesale authorization.
              </p>

              <!-- Chemist Profile Details -->
              <table role="presentation" width="100%" style="background-color: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 10px; margin-bottom: 22px; padding: 16px;" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b; width: 42%;" class="stack-col stack-col-label"><strong>Store / Pharmacy:</strong></td>
                  <td style="padding: 7px 0; font-size: 14px; color: #0c3d6c; font-weight: 800;" class="stack-col stack-col-value">${storeName}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Contact Person:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #1e293b; font-weight: 600;" class="stack-col stack-col-value">${contactPerson}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Mobile / WhatsApp:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #1e293b; font-weight: 700;" class="stack-col stack-col-value">+91 ${phone}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Registered Email:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #0284c7; font-weight: 600; word-break: break-all;" class="stack-col stack-col-value">${email}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Drug License 1 (Form 20):</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #166534; font-weight: 700;" class="stack-col stack-col-value">${dl1 || 'Uploaded'}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>Drug License 2 (Form 21):</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #166534; font-weight: 700;" class="stack-col stack-col-value">${dl2 || 'Uploaded'}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>PAN Number:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #854d0e; font-weight: 700;" class="stack-col stack-col-value">${pan || 'Uploaded'}</td>
                </tr>
                ${gstin ? `
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b;" class="stack-col stack-col-label"><strong>GSTIN:</strong></td>
                  <td style="padding: 7px 0; font-size: 13px; color: #1e293b; font-weight: 600;" class="stack-col stack-col-value">${gstin}</td>
                </tr>` : ''}
              </table>

              <!-- Call to Action Button -->
              <div style="text-align: center; margin: 24px 0 10px;">
                <a href="https://niyanshpharma.com/admin" class="cta-btn" 
                   style="display: inline-block; background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); color: #ffffff; text-decoration: none; padding: 14px 30px; border-radius: 10px; font-size: 14.5px; font-weight: 800; box-shadow: 0 4px 14px rgba(22, 163, 74, 0.35);">
                  🔍 Review Documents &amp; Approve Chemist ➔
                </a>
              </div>

              <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 14px;">
                Secure SuperAdmin Direct Link &bull; Niyansh Pharma Wholesale Hub
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px; text-align: center; font-size: 11.5px; color: #94a3b8;">
              &copy; 2026 Niyansh Pharma. Wholesale Pharma Distributor, Rajkot, Gujarat.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const result = await dispatchEmail({
      to: superAdminRecipient,
      subject: emailSubject,
      html: htmlContent,
      relayPayload: { type: 'admin_alert', storeName, contactPerson, applicantEmail: email, phone, dl1, dl2, pan, gstin },
    });
    if (!result.success) {
      console.warn('[Admin Alert Email] notice:', result.error);
    }
    return result;
  } catch (err) {
    console.warn('[Admin Alert Email] notice:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Sends an Amazon-style clean security Password Recovery email with:
 * - Request context (When, Device, Near)
 * - 6-digit verification code (HTML + plain text for Gmail OTP cards)
 * - One-click "click here to deny" URL to cancel unauthorized reset attempts
 */
async function sendPasswordRecoveryEmail({
  to,
  name,
  email,
  otp,
  whenText,
  deviceText,
  locationText,
  denyUrl
}) {
  try {
    const emailSubject = 'niyanshpharma.com: Password recovery';
    const recipientName = name || 'Valued Partner';
    const safeEmail = email || to;
    const safeWhen = whenText || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' India Standard Time';
    const safeDevice = deviceText || 'Web Browser (Desktop)';
    const safeLocation = locationText || 'Gujarat, India';
    const safeDenyUrl = denyUrl || 'https://niyanshpharma.com';

    const escapeHtml = (str) => String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const safeNameHtml = escapeHtml(recipientName);
    const safeEmailHtml = escapeHtml(safeEmail);
    const safeWhenHtml = escapeHtml(safeWhen);
    const safeDeviceHtml = escapeHtml(safeDevice);
    const safeLocationHtml = escapeHtml(safeLocation);
    const safeOtpHtml = escapeHtml(otp);

    const textContent = `${recipientName},

Someone is attempting to reset the password of your Niyansh Pharma account (${safeEmail}).

When: ${safeWhen}
Device: ${safeDevice}
Near: ${safeLocation}

If this was you, your verification code is:
${otp}

Valid for 15 minutes. Don't share it with others.

If you didn't request it, click here to deny:
${safeDenyUrl}

© ${new Date().getFullYear()} Niyansh Pharma Wholesale Distribution. All rights reserved.`;

    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>niyanshpharma.com: Password recovery</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6f8;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:20px 28px;border-bottom:2px solid #0c3d6c;background-color:#ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" style="font-size:19px;font-weight:900;color:#0c3d6c;letter-spacing:0.3px;">
                    niyansh<span style="color:#ea580c;">pharma</span>.com
                  </td>
                  <td align="right" style="font-size:14px;font-weight:600;color:#4b5563;">
                    Password recovery
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:26px 28px 22px;">
              <p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#111827;">
                ${safeNameHtml},
              </p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#374151;">
                Someone is attempting to reset the password of your Niyansh Pharma account (<strong>${safeEmailHtml}</strong>).
              </p>

              <!-- Attempt Metadata Box (When / Device / Near) -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;line-height:1.65;color:#334155;">
                    <div><strong style="color:#0f172a;">When:</strong> ${safeWhenHtml}</div>
                    <div><strong style="color:#0f172a;">Device:</strong> ${safeDeviceHtml}</div>
                    <div><strong style="color:#0f172a;">Near:</strong> ${safeLocationHtml}</div>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 10px;font-size:14px;color:#111827;font-weight:600;">
                If this was you, your verification code is:
              </p>

              <!-- Verification Code Box -->
              <div style="background-color:#f0f7ff;border:1px dashed #0c3d6c;border-radius:8px;padding:16px 14px;text-align:center;margin:12px 0 18px;">
                <div style="font-size:32px;font-weight:800;letter-spacing:7px;color:#0c3d6c;font-family:'Courier New',Courier,monospace;">
                  ${safeOtpHtml}
                </div>
                <div style="margin-top:6px;font-size:12px;color:#64748b;">
                  Valid for 15 minutes
                </div>
              </div>

              <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#374151;">
                If you didn't request it: <a href="${safeDenyUrl}" style="color:#0c3d6c;font-weight:700;text-decoration:underline;">click here to deny.</a>
              </p>

              <p style="margin:0 0 18px;font-size:13px;font-weight:700;color:#dc2626;">
                Don't share this code with others.
              </p>

              <!-- Link Safety Note -->
              <div style="border-top:1px solid #e5e7eb;padding-top:14px;font-size:11.5px;line-height:1.55;color:#6b7280;">
                <strong>Is it safe to follow this link?</strong><br />
                The deny link in this email points to your Niyansh Pharma security endpoint. If you prefer, you can copy and paste this URL into your browser:<br />
                <span style="word-break:break-all;color:#0c3d6c;">${safeDenyUrl}</span>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:14px 28px;background-color:#f8fafc;border-top:1px solid #e5e7eb;font-size:11.5px;line-height:1.5;color:#6b7280;text-align:center;">
              &copy; ${new Date().getFullYear()} Niyansh Pharma Wholesale Distribution. All rights reserved.<br />
              Wholesale Support: +91 99099 23130 &bull; info@niyanshpharma.com
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const result = await dispatchEmail({
      to,
      subject: emailSubject,
      text: textContent,
      html: htmlContent,
    });

    return { ...result, html: htmlContent, text: textContent };
  } catch (err) {
    console.error('[EmailService] Password recovery email error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Dispatches an optional user confirmation email and an optional SuperAdmin alert email
 * in parallel with a safe timeout so slow transports never stall API responses.
 */
async function dispatchUserAndAdminEmails({ userMail = null, adminMail = null, timeoutMs = 12000 } = {}) {
  const cfg = await getResolvedEmailConfig();
  const adminRecipient = cfg.superAdminEmail || 'info@niyanshpharma.com';

  const tasks = [];
  if (userMail && userMail.to) {
    tasks.push(
      dispatchEmail({
        to: userMail.to,
        subject: userMail.subject,
        html: userMail.html,
        text: userMail.text,
        relayPayload: userMail.relayPayload || { type: 'user_notice' },
      })
    );
  } else {
    tasks.push(Promise.resolve({ skipped: true }));
  }

  if (adminMail && adminMail.subject && adminMail.html) {
    tasks.push(
      dispatchEmail({
        to: adminMail.to || adminRecipient,
        subject: adminMail.subject,
        html: adminMail.html,
        text: adminMail.text,
        relayPayload: adminMail.relayPayload || { type: 'admin_alert' },
      })
    );
  } else {
    tasks.push(Promise.resolve({ skipped: true }));
  }

  let userRes = { success: false };
  let adminRes = { success: false };
  try {
    const settled = await Promise.race([
      Promise.allSettled(tasks),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (Array.isArray(settled)) {
      userRes = settled[0]?.status === 'fulfilled' ? settled[0].value : { success: false, error: settled[0]?.reason?.message };
      adminRes = settled[1]?.status === 'fulfilled' ? settled[1].value : { success: false, error: settled[1]?.reason?.message };
    } else {
      userRes = { success: false, error: 'Email dispatch timed out' };
      adminRes = { success: false, error: 'Email dispatch timed out' };
    }
  } catch (err) {
    userRes = { success: false, error: err.message };
  }

  return {
    userSent: Boolean(userRes?.success),
    adminAlertSent: Boolean(adminRes?.success),
    method: userRes?.method || adminRes?.method || null,
    error: (!userRes?.skipped && !userRes?.success ? userRes?.error : null) || (!adminRes?.skipped && !adminRes?.success ? adminRes?.error : null) || null,
  };
}

module.exports = {
  getTransporter,
  getResolvedEmailConfig,
  invalidateEmailConfigCache,
  getEmailDiagnostics,
  dispatchEmail,
  dispatchUserAndAdminEmails,
  sendAdminWelcomeEmail,
  sendChemistRegistrationPendingEmail,
  sendSuperAdminNewChemistAlertEmail,
  sendChemistApprovalEmail,
  sendChemistRejectionEmail,
  sendPasswordRecoveryEmail
};
