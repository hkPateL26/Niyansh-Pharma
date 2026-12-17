const SiteSetting = require('../models/SiteSetting');
const User = require('../models/User');
const { dispatchEmail } = require('./emailService');
const { renderBrandedEmail } = require('./emailTemplates');

const SETTING_KEY = 'maintenance_mode';
const CACHE_TTL_MS = 5000;

let cachedState = null;
let cachedAt = 0;

function normalizeState(raw) {
  const val = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: Boolean(val.enabled),
    note: typeof val.note === 'string' ? val.note.trim() : '',
    updatedAt: val.updatedAt || null,
    updatedBy: val.updatedBy || null,
    history: Array.isArray(val.history) ? val.history.slice(0, 50) : [],
  };
}

function invalidateMaintenanceCache() {
  cachedState = null;
  cachedAt = 0;
}

async function getMaintenanceState({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedState && now - cachedAt < CACHE_TTL_MS) {
    return cachedState;
  }
  try {
    const doc = await SiteSetting.findOne({ key: SETTING_KEY });
    cachedState = normalizeState(doc?.value);
    cachedAt = now;
  } catch (err) {
    if (!cachedState) {
      cachedState = normalizeState({ enabled: false });
    }
  }
  return cachedState;
}

async function setMaintenanceState({ enabled, note = '', user = null }) {
  const current = await getMaintenanceState({ forceRefresh: true });
  const nowIso = new Date().toISOString();
  const cleanNote = String(note || '').trim().slice(0, 300);
  const byName = user?.name || 'Super Admin';
  const byEmail = user?.email || 'info@niyanshpharma.com';

  const historyEntry = {
    id: `MNT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    action: enabled ? 'ON' : 'OFF',
    timestamp: nowIso,
    byName,
    byEmail,
    note: cleanNote,
    emailsTotal: 0,
    emailsSent: 0,
    emailsFailed: 0,
  };

  const nextState = normalizeState({
    enabled: Boolean(enabled),
    note: cleanNote,
    updatedAt: nowIso,
    updatedBy: { id: String(user?._id || ''), name: byName, email: byEmail },
    history: [historyEntry, ...current.history].slice(0, 50),
  });

  await SiteSetting.findOneAndUpdate(
    { key: SETTING_KEY },
    { value: nextState },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  cachedState = nextState;
  cachedAt = Date.now();
  return { state: nextState, historyEntryId: historyEntry.id };
}

async function updateHistoryEmailStats(historyEntryId, { emailsTotal = 0, emailsSent = 0, emailsFailed = 0 }) {
  try {
    const current = await getMaintenanceState({ forceRefresh: true });
    const updatedHistory = current.history.map((entry) =>
      entry.id === historyEntryId
        ? { ...entry, emailsTotal, emailsSent, emailsFailed }
        : entry
    );
    const nextState = { ...current, history: updatedHistory };
    await SiteSetting.findOneAndUpdate(
      { key: SETTING_KEY },
      { value: nextState },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    cachedState = nextState;
    cachedAt = Date.now();
  } catch (err) {
    console.warn('[Maintenance] Could not update history email stats:', err.message);
  }
}

function buildMaintenanceEmailContent({ enabled, note, recipientName, changedByName }) {
  const safeName = recipientName || 'Partner';
  const noteBlock = note
    ? `<div style="background:${enabled ? '#fffbeb' : '#f0fdf4'};border:1px solid ${enabled ? '#fde68a' : '#bbf7d0'};padding:12px 14px;border-radius:8px;margin:14px 0;font-size:13.5px;color:#334155;"><strong>Notice:</strong> ${note.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
    : '';

  if (enabled) {
    const subject = '⚠️ Niyansh Pharma — Scheduled Website Maintenance Notice';
    const bodyHtml = `
      <p style="margin:0 0 12px;">Dear <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 12px;">
        Please note that the <strong>Niyansh Pharma B2B Wholesale &amp; Chemist Portal</strong> (<code>niyanshpharma.com</code>) is currently undergoing <strong>scheduled maintenance</strong>.
      </p>
      ${noteBlock}
      <p style="margin:0 0 12px;">
        During this window, public browsing and chemist ordering are temporarily paused while we upgrade our systems. For urgent orders or dispatch support, please contact our Wholesale Desk directly:
      </p>
      <p style="margin:0 0 8px;">📞 <strong>+91 99099 23130</strong> &nbsp;|&nbsp; ✉️ <strong>info@niyanshpharma.com</strong></p>
      <p style="margin:12px 0 0;font-size:12px;color:#64748b;">Updated by: ${changedByName || 'Niyansh Super Admin'}</p>
    `;
    const html = renderBrandedEmail({
      title: 'Scheduled Maintenance Notice',
      preheader: 'Niyansh Pharma portal is temporarily under scheduled maintenance.',
      badgeText: 'MAINTENANCE MODE ON',
      badgeTone: 'warning',
      bodyHtml,
    });
    const text = `Dear ${safeName}, Niyansh Pharma portal (niyanshpharma.com) is currently under scheduled maintenance.${note ? ` Notice: ${note}` : ''} For urgent orders call +91 99099 23130.`;
    return { subject, html, text };
  }

  const subject = '✅ Niyansh Pharma — Website Is Back Online!';
  const bodyHtml = `
    <p style="margin:0 0 12px;">Dear <strong>${safeName}</strong>,</p>
    <p style="margin:0 0 12px;">
      Good news! Scheduled maintenance on the <strong>Niyansh Pharma B2B Wholesale &amp; Chemist Portal</strong> is now complete, and all services are <strong>back online</strong>.
    </p>
    ${noteBlock}
    <p style="margin:0 0 16px;">
      You can now log in, browse live inventory, place orders, and view your ledger as usual.
    </p>
    <div style="text-align:center;margin:18px 0;">
      <a href="https://niyanshpharma.com" target="_blank" style="background:#0c3d6c;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:8px;font-weight:700;font-size:14px;display:inline-block;">
        Open Niyansh Pharma Portal →
      </a>
    </div>
    <p style="margin:12px 0 0;font-size:12px;color:#64748b;">Updated by: ${changedByName || 'Niyansh Super Admin'}</p>
  `;
  const html = renderBrandedEmail({
    title: 'Website Is Back Online',
    preheader: 'Niyansh Pharma portal is live again and ready for orders.',
    badgeText: 'SYSTEM ONLINE',
    badgeTone: 'success',
    bodyHtml,
  });
  const text = `Dear ${safeName}, Niyansh Pharma portal (https://niyanshpharma.com) is now back online and ready for orders.`;
  return { subject, html, text };
}

async function broadcastMaintenanceEmails({ enabled, note, changedByName }) {
  try {
    const allUsers = await User.find({});
    const list = Array.isArray(allUsers) ? allUsers : [];
    const seenEmails = new Set();
    const recipients = [];

    for (const u of list) {
      const role = String(u?.role || '').toLowerCase();
      if (!['chemist', 'admin', 'superadmin'].includes(role)) continue;
      if (u.isActive === false || u.status === 'rejected') continue;
      const email = String(u.email || '').trim().toLowerCase();
      if (!email || !email.includes('@') || seenEmails.has(email)) continue;
      seenEmails.add(email);
      recipients.push({
        email,
        name: u.companyName || u.name || (role === 'chemist' ? 'Chemist Partner' : 'Admin Team'),
      });
    }

    let emailsSent = 0;
    let emailsFailed = 0;
    const BATCH_SIZE = 10;

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const batch = recipients.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(
        batch.map((r) => {
          const { subject, html, text } = buildMaintenanceEmailContent({
            enabled,
            note,
            recipientName: r.name,
            changedByName,
          });
          return dispatchEmail({
            to: r.email,
            subject,
            html,
            text,
            relayPayload: { type: enabled ? 'maintenance_on' : 'maintenance_off' },
          });
        })
      );
      for (const res of settled) {
        if (res.status === 'fulfilled' && res.value?.success) {
          emailsSent++;
        } else {
          emailsFailed++;
        }
      }
    }

    return {
      emailsTotal: recipients.length,
      emailsSent,
      emailsFailed,
    };
  } catch (err) {
    console.error('[Maintenance] Broadcast error:', err.message);
    return { emailsTotal: 0, emailsSent: 0, emailsFailed: 0 };
  }
}

module.exports = {
  getMaintenanceState,
  setMaintenanceState,
  updateHistoryEmailStats,
  broadcastMaintenanceEmails,
  invalidateMaintenanceCache,
};
