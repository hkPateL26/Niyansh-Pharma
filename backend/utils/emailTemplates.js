let mjml2html = null;
try {
  mjml2html = require('mjml');
} catch (_) {
  mjml2html = null;
}

const BRAND_GIF_URL = 'https://niyanshpharma.com/niyansh.gif';
const PORTAL_URL = 'https://niyanshpharma.com';
const ADMIN_URL = 'https://niyanshpharma.com/admin';
const SUPPORT_PHONE = '+91 99099 23130';
const SUPPORT_EMAIL = 'info@niyanshpharma.com';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDateIst(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return 'Just now';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' IST';
}

const BANNER_TONES = {
  teal: { bg: '#ecfdf5', border: '#10b981', text: '#065f46' },
  blue: { bg: '#eff6ff', border: '#0284c7', text: '#0c3d6c' },
  amber: { bg: '#fef3c7', border: '#f59e0b', text: '#92400e' },
  red: { bg: '#fee2e2', border: '#ef4444', text: '#991b1b' },
};

function renderKeyValueTableHtml(rows = []) {
  const validRows = rows.filter((r) => r && r.label && r.value !== undefined && r.value !== null && String(r.value).trim() !== '');
  if (!validRows.length) return '';

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
      ${validRows
        .map(
          (row, idx) => `
        <tr>
          <td style="padding:10px 14px;font-size:12.5px;font-weight:700;color:#64748b;width:38%;vertical-align:top;${idx < validRows.length - 1 ? 'border-bottom:1px solid #e2e8f0;' : ''}">${escapeHtml(row.label)}</td>
          <td style="padding:10px 14px;font-size:13px;font-weight:${row.bold ? '800' : '600'};color:${row.color || '#0f172a'};word-break:break-word;vertical-align:top;${idx < validRows.length - 1 ? 'border-bottom:1px solid #e2e8f0;' : ''}">${row.rawHtml ? row.value : escapeHtml(row.value)}</td>
        </tr>`
        )
        .join('')}
    </table>
  `;
}

function renderDataGridTableHtml({ headers = [], rows = [], alignRightCols = [] }) {
  if (!rows.length) return '';
  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
      <thead>
        <tr style="background-color:#0c3d6c;">
          ${headers
            .map(
              (h, idx) =>
                `<th align="${alignRightCols.includes(idx) ? 'right' : 'left'}" style="padding:10px 12px;font-size:11.5px;font-weight:800;color:#ffffff;text-transform:uppercase;letter-spacing:0.4px;">${escapeHtml(h)}</th>`
            )
            .join('')}
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (cells, rIdx) => `
          <tr style="background-color:${rIdx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            ${cells
              .map(
                (cell, cIdx) =>
                  `<td align="${alignRightCols.includes(cIdx) ? 'right' : 'left'}" style="padding:9px 12px;font-size:12.5px;color:#1e293b;border-top:1px solid #e2e8f0;word-break:break-word;">${escapeHtml(cell)}</td>`
              )
              .join('')}
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;
}

/**
 * Compiles a clean, mobile/desktop responsive Niyansh Pharma email using MJML.
 */
async function renderBrandedEmail({
  previewText = '',
  headerSubtitle = 'Wholesale Pharmaceutical Distribution • PAN India',
  bannerText = '',
  bannerTone = 'blue',
  greeting = '',
  introHtml = '',
  detailsRows = [],
  gridSectionTitle = '',
  gridTable = null,
  calloutTitle = '',
  calloutHtml = '',
  calloutTone = 'blue',
  ctaText = '',
  ctaUrl = PORTAL_URL,
  secondaryNote = '',
}) {
  const tone = BANNER_TONES[bannerTone] || BANNER_TONES.blue;
  const callout = BANNER_TONES[calloutTone] || BANNER_TONES.blue;
  const detailsHtml = renderKeyValueTableHtml(detailsRows);
  const gridHtml = gridTable ? renderDataGridTableHtml(gridTable) : '';

  const mjmlSource = `
<mjml>
  <mj-head>
    <mj-title>${escapeHtml(headerSubtitle)}</mj-title>
    ${previewText ? `<mj-preview>${escapeHtml(previewText)}</mj-preview>` : ''}
    <mj-attributes>
      <mj-all font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" />
      <mj-text font-size="14px" line-height="1.6" color="#334155" padding="0" />
      <mj-section padding="0" />
    </mj-attributes>
    <mj-style inline="inline">
      .np-table-wrap { width: 100%; overflow-x: auto; }
    </mj-style>
  </mj-head>
  <mj-body background-color="#f1f5f9" width="620px">
    <mj-section padding="20px 10px 8px 10px">
      <mj-column background-color="#071e3d" border-radius="14px 14px 0 0" padding="24px 20px 20px 20px">
        <mj-image src="${BRAND_GIF_URL}" alt="Niyansh Pharma" width="170px" border-radius="8px" padding="0 0 10px 0" />
        <mj-text align="center" color="#93c5fd" font-size="11px" font-weight="700" letter-spacing="1.6px" text-transform="uppercase">
          ${escapeHtml(headerSubtitle)}
        </mj-text>
      </mj-column>
    </mj-section>

    ${bannerText ? `
    <mj-section padding="0 10px">
      <mj-column background-color="${tone.bg}" border-bottom="2px solid ${tone.border}" padding="12px 18px">
        <mj-text align="center" color="${tone.text}" font-size="13px" font-weight="800" letter-spacing="0.4px">
          ${escapeHtml(bannerText)}
        </mj-text>
      </mj-column>
    </mj-section>` : ''}

    <mj-section padding="0 10px">
      <mj-column background-color="#ffffff" padding="26px 24px 22px 24px">
        ${greeting ? `<mj-text color="#0c3d6c" font-size="19px" font-weight="800" padding="0 0 10px 0">${escapeHtml(greeting)}</mj-text>` : ''}
        ${introHtml ? `<mj-text padding="0 0 18px 0">${introHtml}</mj-text>` : ''}
        ${detailsHtml ? `<mj-text padding="0 0 18px 0"><div class="np-table-wrap">${detailsHtml}</div></mj-text>` : ''}
        ${gridSectionTitle ? `<mj-text color="#0c3d6c" font-size="13px" font-weight="800" text-transform="uppercase" letter-spacing="0.5px" padding="4px 0 8px 0">${escapeHtml(gridSectionTitle)}</mj-text>` : ''}
        ${gridHtml ? `<mj-text padding="0 0 18px 0"><div class="np-table-wrap">${gridHtml}</div></mj-text>` : ''}
        ${calloutHtml ? `
          <mj-text padding="0 0 18px 0">
            <div style="background-color:${callout.bg};border-left:4px solid ${callout.border};border-radius:8px;padding:14px 16px;color:${callout.text};font-size:13px;line-height:1.6;">
              ${calloutTitle ? `<div style="font-weight:800;margin-bottom:4px;font-size:13.5px;">${escapeHtml(calloutTitle)}</div>` : ''}
              ${calloutHtml}
            </div>
          </mj-text>` : ''}
        ${ctaText ? `
          <mj-button background-color="#0c3d6c" color="#ffffff" font-size="14px" font-weight="800" border-radius="8px" inner-padding="13px 26px" href="${escapeHtml(ctaUrl)}" padding="6px 0 18px 0">
            ${escapeHtml(ctaText)}
          </mj-button>` : ''}
        ${secondaryNote ? `<mj-text align="center" color="#64748b" font-size="12.5px" padding="4px 0 0 0">${secondaryNote}</mj-text>` : ''}
      </mj-column>
    </mj-section>

    <mj-section padding="0 10px 24px 10px">
      <mj-column background-color="#f8fafc" border-top="1px solid #e2e8f0" border-radius="0 0 14px 14px" padding="18px 20px">
        <mj-text align="center" color="#475569" font-size="12px" font-weight="700" padding="0 0 4px 0">
          Niyansh Pharma • Block no. 52B, Panchayat Nagar-3, Rajkot, Gujarat - 360005
        </mj-text>
        <mj-text align="center" color="#64748b" font-size="11.5px">
          Wholesale Desk: ${SUPPORT_PHONE} &bull; Email: ${SUPPORT_EMAIL}
        </mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;

  if (typeof mjml2html === 'function') {
    try {
      const compiled = await Promise.resolve(mjml2html(mjmlSource, { validationLevel: 'soft' }));
      if (compiled && compiled.html) {
        return compiled.html;
      }
    } catch (err) {
      console.warn('[EmailTemplates] MJML compile fallback:', err.message);
    }
  }

  return `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#f1f5f9;padding:20px;"><div style="max-width:620px;margin:auto;background:#fff;padding:24px;border-radius:12px;"><h2>${escapeHtml(greeting || headerSubtitle)}</h2><p>${introHtml}</p>${detailsHtml}${gridHtml}</div></body></html>`;
}

const ENQUIRY_META = {
  Partner: {
    userSubject: 'Niyansh Pharma — Wholesale Partner Application Received',
    userBanner: 'PARTNER ONBOARDING APPLICATION RECEIVED',
    userIntro: 'Thank you for applying to become an authorized B2B Wholesale / Distribution Partner with <strong>Niyansh Pharma</strong>. Our partnerships team has received your store & license details.',
    userCallout: 'Our business development desk is reviewing your pharmacy/distribution profile and will contact you within <strong>24 business hours</strong>.',
    adminSubjectPrefix: 'New Wholesale Partner Lead',
  },
  Manufacturing: {
    userSubject: 'Niyansh Pharma — Third-Party Manufacturing Enquiry Received',
    userBanner: 'THIRD-PARTY MANUFACTURING ENQUIRY RECEIVED',
    userIntro: 'Thank you for submitting your contract / third-party pharmaceutical manufacturing enquiry with <strong>Niyansh Pharma</strong>.',
    userCallout: 'Our institutional manufacturing & quotation team will review your requested formulations & batch size and reach out shortly.',
    adminSubjectPrefix: 'New Manufacturing Enquiry',
  },
  Supplier: {
    userSubject: 'Niyansh Pharma — Supplier / Manufacturer Onboarding Received',
    userBanner: 'SUPPLIER ONBOARDING PORTFOLIO RECEIVED',
    userIntro: 'Thank you for submitting your company profile and product catalog to partner with <strong>Niyansh Pharma</strong> as a verified pharmaceutical supplier.',
    userCallout: 'Our procurement & catalog team will evaluate your product list and contact you for commercial terms.',
    adminSubjectPrefix: 'New Supplier Onboarding',
  },
  'Cart Quote': {
    userSubject: 'Niyansh Pharma — Bulk Quote Request Confirmed',
    userBanner: 'BULK WHOLESALE QUOTE REQUEST RECEIVED',
    userIntro: 'We have received your bulk product quotation request. Our wholesale pricing desk will prepare your best PTR/scheme quotation and contact you promptly.',
    userCallout: 'Review your requested medicine list below. For urgent dispatch quotes, call us at <strong>+91 99099 23130</strong>.',
    adminSubjectPrefix: 'New Bulk Cart Quote Request',
  },
  Newsletter: {
    userSubject: 'Welcome to Niyansh Pharma Trade Bulletins & New Launch Alerts',
    userBanner: 'SUBSCRIBED TO NIYANSH PHARMA TRADE BULLETIN',
    userIntro: 'You are now subscribed to receive verified wholesale price drops, 10+1 / 15+2 bonus schemes, and WHO-GMP product launch updates from <strong>Niyansh Pharma</strong>.',
    userCallout: 'Visit our live catalog anytime to check PTR pricing and fast dispatch availability across Gujarat.',
    adminSubjectPrefix: 'New Trade Bulletin Subscriber',
  },
  'General Enquiry': {
    userSubject: 'Niyansh Pharma — We Received Your Enquiry',
    userBanner: 'WHOLESALE DESK ENQUIRY RECEIVED',
    userIntro: 'Thank you for contacting <strong>Niyansh Pharma</strong>. Your message has been logged with our Rajkot wholesale dispatch desk.',
    userCallout: 'A dedicated coordinator will review your enquiry and get back to you shortly.',
    adminSubjectPrefix: 'New Contact Desk Message',
  },
};

async function buildEnquiryEmails(enquiry) {
  const type = enquiry?.type || 'General Enquiry';
  const meta = ENQUIRY_META[type] || ENQUIRY_META['General Enquiry'];
  const refId = `NP-ENQ-${String(enquiry?._id || Date.now()).slice(-6).toUpperCase()}`;

  const itemRows = Array.isArray(enquiry?.items)
    ? enquiry.items.map((it, idx) => [
        `${idx + 1}`,
        it?.product?.name || it?.name || 'Catalog Item',
        it?.product?.company || it?.company || '-',
        `${it?.quantity || 1} units`,
      ])
    : [];

  const rawAttachment = String(enquiry?.attachment || '').trim();
  const safeEmailAttachment = rawAttachment.startsWith('data:')
    ? 'Uploaded Document Attached (View/Download in Admin Console)'
    : rawAttachment;
  const rawMessage = String(enquiry?.message || '').trim();
  const safeEmailMessage = rawMessage
    .replace(/(PORTFOLIO LINK:\s*)data:[^\s\r\n]+/gi, '$1Uploaded Document Attached (View in Admin Console)')
    .replace(/data:[a-z0-9.+\-\/]+;base64,[A-Za-z0-9+/=]+/gi, '[Uploaded Document Attached]');

  const sharedRows = [
    { label: 'Reference ID', value: refId, bold: true, color: '#0c3d6c' },
    { label: 'Enquiry Type', value: type, bold: true },
    { label: 'Name / Contact', value: enquiry?.name || 'Subscriber' },
    { label: 'Phone / WhatsApp', value: enquiry?.phone ? `+91 ${enquiry.phone}` : '' },
    { label: 'Email', value: enquiry?.email || '' },
    { label: 'Designation', value: enquiry?.designation || '' },
    { label: 'Address / Company', value: enquiry?.address || '' },
    { label: 'Attachment', value: safeEmailAttachment },
    { label: 'Submitted At', value: formatDateIst(enquiry?.createdAt) },
  ];

  const userMail = enquiry?.email
    ? {
        to: enquiry.email,
        subject: `${meta.userSubject} (${refId})`,
        html: await renderBrandedEmail({
          previewText: `${meta.userBanner} — Reference ${refId}`,
          headerSubtitle: `Niyansh Pharma • ${type}`,
          bannerText: meta.userBanner,
          bannerTone: 'teal',
          greeting: `Dear ${enquiry?.name && enquiry.name !== 'Trade Bulletin Subscriber' ? enquiry.name : 'Valued Partner'},`,
          introHtml: meta.userIntro,
          detailsRows: type === 'Newsletter'
            ? [
                { label: 'Reference ID', value: refId, bold: true, color: '#0c3d6c' },
                { label: 'Subscribed Email', value: enquiry.email, bold: true },
                { label: 'Date', value: formatDateIst(enquiry?.createdAt) },
              ]
            : sharedRows.concat(safeEmailMessage ? [{ label: 'Submitted Details', value: safeEmailMessage }] : []),
          gridSectionTitle: itemRows.length ? 'Requested Products' : '',
          gridTable: itemRows.length
            ? { headers: ['#', 'Product / Medicine', 'Company', 'Qty'], rows: itemRows, alignRightCols: [3] }
            : null,
          calloutTitle: 'Next Steps',
          calloutHtml: meta.userCallout,
          calloutTone: 'blue',
          ctaText: 'Browse Live Wholesale Catalog',
          ctaUrl: `${PORTAL_URL}/products`,
        }),
      }
    : null;

  const adminMail = {
    subject: `[Lead Alert] ${meta.adminSubjectPrefix}: ${enquiry?.name || enquiry?.email || refId}`,
    html: await renderBrandedEmail({
      previewText: `${meta.adminSubjectPrefix} from ${enquiry?.name || enquiry?.email}`,
      headerSubtitle: 'Admin Lead & Enquiry Notification',
      bannerText: `NEW ${type.toUpperCase()} SUBMISSION (${refId})`,
      bannerTone: 'amber',
      greeting: 'New Website Enquiry Submitted',
      introHtml: `A visitor submitted the <strong>${escapeHtml(type)}</strong> form on <strong>niyanshpharma.com</strong>. Please review and follow up.`,
      detailsRows: sharedRows.concat(safeEmailMessage ? [{ label: 'Full Message / Specs', value: safeEmailMessage }] : []),
      gridSectionTitle: itemRows.length ? 'Requested Quote Items' : '',
      gridTable: itemRows.length
        ? { headers: ['#', 'Product / Medicine', 'Company', 'Qty'], rows: itemRows, alignRightCols: [3] }
        : null,
      ctaText: 'Open Admin Enquiries Console',
      ctaUrl: ADMIN_URL,
    }),
  };

  return { userMail, adminMail };
}

async function buildCareerEmails(career) {
  const refId = `NP-JOB-${String(career?._id || Date.now()).slice(-6).toUpperCase()}`;
  const resumeLink = career?.resumePath
    ? career.resumePath.startsWith('http')
      ? career.resumePath
      : `https://niyanshpharma.com${career.resumePath}`
    : 'Not uploaded';

  const details = [
    { label: 'Application Ref', value: refId, bold: true, color: '#0c3d6c' },
    { label: 'Candidate Name', value: career?.name, bold: true },
    { label: 'Applied Position', value: career?.position, bold: true, color: '#0f766e' },
    { label: 'Experience', value: career?.experience },
    { label: 'Mobile', value: career?.phone ? `+91 ${career.phone}` : '' },
    { label: 'Email', value: career?.email },
    { label: 'Cover Letter', value: career?.coverLetter || '' },
    { label: 'Submitted At', value: formatDateIst(career?.createdAt) },
  ];

  const userMail = career?.email
    ? {
        to: career.email,
        subject: `Niyansh Pharma Careers — Application Received for ${career.position} (${refId})`,
        html: await renderBrandedEmail({
          previewText: `Your application for ${career.position} has been received.`,
          headerSubtitle: 'Niyansh Pharma • Careers & Talent Desk',
          bannerText: 'JOB APPLICATION RECEIVED',
          bannerTone: 'teal',
          greeting: `Dear ${career.name},`,
          introHtml: `Thank you for applying for the <strong>${escapeHtml(career.position)}</strong> role at <strong>Niyansh Pharma</strong>. Your resume and application details have been recorded.`,
          detailsRows: details,
          calloutTitle: 'Hiring Process Update',
          calloutHtml: 'Our HR & operations team reviews every application carefully. Shortlisted candidates will be contacted directly by phone or email for an interview.',
          calloutTone: 'blue',
          ctaText: 'Explore Niyansh Pharma',
          ctaUrl: PORTAL_URL,
        }),
      }
    : null;

  const adminMail = {
    subject: `[HR Alert] Job Application: ${career?.position} — ${career?.name} (${refId})`,
    html: await renderBrandedEmail({
      previewText: `${career?.name} applied for ${career?.position}`,
      headerSubtitle: 'HR Recruitment Notification Desk',
      bannerText: `NEW CAREER APPLICATION: ${String(career?.position || '').toUpperCase()}`,
      bannerTone: 'blue',
      greeting: 'New Candidate Application Received',
      introHtml: `<strong>${escapeHtml(career?.name)}</strong> submitted a job application for <strong>${escapeHtml(career?.position)}</strong>.`,
      detailsRows: details.concat([{ label: 'Resume / CV Link', value: resumeLink }]),
      ctaText: 'View Applications in Admin Panel',
      ctaUrl: ADMIN_URL,
    }),
  };

  return { userMail, adminMail };
}

async function buildOrderCreatedEmails(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const itemRows = items.map((it, idx) => [
    `${idx + 1}`,
    it?.name || 'Medicine',
    `${it?.quantity || 1}`,
    formatInr(it?.rate ?? it?.price ?? 0),
    formatInr(it?.amount ?? (Number(it?.rate ?? it?.price ?? 0) * Number(it?.quantity || 1))),
  ]);

  const confirmUrl = `${PORTAL_URL}/order-confirmation/${encodeURIComponent(order?.orderNumber || '')}`;
  const fullAddress = [order?.deliveryAddress, order?.city, order?.pincode].filter(Boolean).join(', ');

  const detailsRows = [
    { label: 'Order Number', value: order?.orderNumber, bold: true, color: '#0c3d6c' },
    { label: 'Tracking Reference', value: order?.trackingId || 'Assigned on dispatch', bold: true, color: '#0f766e' },
    { label: 'Pharmacy / Store', value: order?.shopName, bold: true },
    { label: 'Mobile', value: order?.retailerMobile ? `+91 ${order.retailerMobile}` : '' },
    { label: 'Email', value: order?.retailerEmail || '' },
    { label: 'GSTIN / Drug License', value: [order?.gstin, order?.drugLicense].filter(Boolean).join(' • ') },
    { label: 'Delivery Mode', value: order?.deliveryMethod || 'Wholesale Dispatch' },
    { label: 'Delivery Address', value: fullAddress },
    { label: 'Payment Terms / Status', value: `${order?.paymentMethod || 'Credit'} (${order?.paymentStatus || 'Pending'})` },
    { label: 'Subtotal / GST', value: `${formatInr(order?.subTotal)} + GST ${formatInr(order?.gstAmount)}` },
    { label: 'Grand Total', value: formatInr(order?.grandTotal), bold: true, color: '#0c3d6c' },
  ];

  const isConfirmedPaid = String(order?.paymentStatus || '').toLowerCase() === 'paid' || String(order?.orderStatus || '').toLowerCase() === 'confirmed';

  const userMail = order?.retailerEmail
    ? {
        to: order.retailerEmail,
        subject: `${isConfirmedPaid ? 'Order Confirmed' : 'Order Booked'}: ${order.orderNumber} (${formatInr(order.grandTotal)}) — Niyansh Pharma`,
        html: await renderBrandedEmail({
          previewText: `Order ${order.orderNumber} ${isConfirmedPaid ? 'confirmed' : 'booked'} for ${order.shopName} (${formatInr(order.grandTotal)})`,
          headerSubtitle: isConfirmedPaid ? 'Niyansh Pharma • B2B Order Confirmation' : 'Niyansh Pharma • B2B Order Booked',
          bannerText: `${isConfirmedPaid ? 'ORDER CONFIRMED' : 'ORDER BOOKED'}: ${order.orderNumber}`,
          bannerTone: 'teal',
          greeting: `Thank you, ${order.shopName}!`,
          introHtml: isConfirmedPaid
            ? `Your wholesale order <strong>${escapeHtml(order.orderNumber)}</strong> is confirmed and queued for dispatch.`
            : `Your wholesale order <strong>${escapeHtml(order.orderNumber)}</strong> has been booked and logged for verification &amp; dispatch.`,
          detailsRows,
          gridSectionTitle: `Order Line Items (${items.length})`,
          gridTable: {
            headers: ['#', 'Product / Medicine', 'Qty', 'Rate', 'Amount'],
            rows: itemRows,
            alignRightCols: [2, 3, 4],
          },
          calloutTitle: 'Dispatch & Tracking Note',
          calloutHtml: 'Once your order is confirmed and our warehouse dispatches your consignment, you will receive a dedicated dispatch email with your live courier/transport tracking details.',
          calloutTone: 'blue',
          ctaText: 'View Order Status & Track',
          ctaUrl: confirmUrl,
        }),
      }
    : null;

  const adminMail = {
    subject: `[New B2B Order] ${order.orderNumber} — ${order.shopName} (${formatInr(order.grandTotal)})`,
    html: await renderBrandedEmail({
      previewText: `New order ${order.orderNumber} worth ${formatInr(order.grandTotal)} from ${order.shopName}`,
      headerSubtitle: 'Admin Order & Dispatch Alert',
      bannerText: `NEW WHOLESALE ORDER: ${order.orderNumber}`,
      bannerTone: 'amber',
      greeting: 'New Wholesale Order Placed',
      introHtml: `<strong>${escapeHtml(order.shopName)}</strong> placed a B2B order totaling <strong>${formatInr(order.grandTotal)}</strong>.`,
      detailsRows,
      gridSectionTitle: `Ordered Formulations (${items.length})`,
      gridTable: {
        headers: ['#', 'Product / Medicine', 'Qty', 'Rate', 'Amount'],
        rows: itemRows,
        alignRightCols: [2, 3, 4],
      },
      ctaText: 'Manage & Dispatch Order in Admin',
      ctaUrl: ADMIN_URL,
    }),
  };

  return { userMail, adminMail };
}

async function buildOrderDispatchTrackingEmail(order) {
  const dispatch = order?.dispatchDetails || {};
  const confirmUrl = `${PORTAL_URL}/order-confirmation/${encodeURIComponent(order?.orderNumber || '')}`;
  const detailsRows = [
    { label: 'Order Number', value: order?.orderNumber, bold: true, color: '#0c3d6c' },
    { label: 'Tracking Number', value: order?.trackingId, bold: true, color: '#0f766e' },
    { label: 'Current Status', value: order?.orderStatus || 'Dispatched', bold: true },
    { label: 'Dispatch Mode', value: dispatch?.mode || order?.deliveryMethod || 'Courier / Transport' },
    { label: 'Courier / Transporter', value: dispatch?.courierName || dispatch?.transporterName || '' },
    { label: 'LR / AWB / Reference', value: dispatch?.trackingNumber || dispatch?.lrNumber || dispatch?.vehicleNumber || '' },
    { label: 'Dispatched By', value: dispatch?.dispatchedBy || 'Niyansh Pharma Warehouse' },
    { label: 'Dispatched At', value: formatDateIst(dispatch?.dispatchedAt || new Date()) },
    { label: 'Store Name', value: order?.shopName },
    { label: 'Order Amount', value: formatInr(order?.grandTotal), bold: true },
  ];

  return {
    subject: `Order Dispatched: ${order.orderNumber} | Tracking ID: ${order.trackingId} — Niyansh Pharma`,
    html: await renderBrandedEmail({
      previewText: `Your order ${order.orderNumber} has been dispatched. Tracking ID: ${order.trackingId}`,
      headerSubtitle: 'Niyansh Pharma • Live Consignment Dispatch',
      bannerText: `DISPATCHED • TRACKING ID: ${order.trackingId}`,
      bannerTone: 'teal',
      greeting: `Good news, ${order?.shopName || 'Partner'}!`,
      introHtml: `Your wholesale order <strong>${escapeHtml(order?.orderNumber)}</strong> has been dispatched from our Rajkot distribution hub. Use the tracking number below to follow delivery.`,
      detailsRows,
      calloutTitle: 'Live Order Tracking',
      calloutHtml: `Save your Tracking ID <strong>${escapeHtml(order?.trackingId)}</strong>. For cold-chain or urgent delivery coordination, call <strong>${SUPPORT_PHONE}</strong>.`,
      calloutTone: 'blue',
      ctaText: 'Track Your Consignment Online',
      ctaUrl: confirmUrl,
    }),
  };
}

async function buildPaymentSubmittedEmails({ ledger, payment, serializedLedger }) {
  const detailsRows = [
    { label: 'Payment Receipt ID', value: payment?.paymentId, bold: true, color: '#0c3d6c' },
    { label: 'Store / Chemist', value: ledger?.shopName, bold: true },
    { label: 'Registered Mobile', value: ledger?.retailerMobile ? `+91 ${ledger.retailerMobile}` : '' },
    { label: 'Amount', value: formatInr(payment?.amount), bold: true, color: '#0f766e' },
    { label: 'Payment Method', value: payment?.method },
    { label: 'UTR / Cheque / Ref', value: payment?.transactionRef || 'N/A', bold: true },
    { label: 'Status', value: payment?.status, bold: true },
    { label: 'Linked Invoice', value: payment?.invoiceNumber || 'FIFO Ledger Settlement' },
    { label: 'Current Balance Due', value: formatInr(serializedLedger?.outstandingBalance ?? ledger?.outstandingBalance), bold: true },
    { label: 'Submitted At', value: formatDateIst(payment?.date) },
  ];

  const isCleared = payment?.status === 'Cleared';
  const recipientEmail = ledger?.email || '';

  const userMail = recipientEmail
    ? {
        to: recipientEmail,
        subject: `Payment ${isCleared ? 'Receipt' : 'Submitted'}: ${formatInr(payment?.amount)} (${payment?.paymentId}) — Niyansh Pharma`,
        html: await renderBrandedEmail({
          previewText: `${formatInr(payment?.amount)} via ${payment?.method} — ${payment?.status}`,
          headerSubtitle: 'Niyansh Pharma • Accounts & Ledger Desk',
          bannerText: isCleared ? 'PAYMENT CLEARED & APPLIED TO LEDGER' : `PAYMENT ${String(payment?.status || 'SUBMITTED').toUpperCase()}`,
          bannerTone: isCleared ? 'teal' : 'amber',
          greeting: `Dear ${ledger?.shopName || 'Pharmacy Partner'},`,
          introHtml: isCleared
            ? `We have received and cleared your payment of <strong>${formatInr(payment?.amount)}</strong>. Your ledger balance has been updated.`
            : `We have received your payment submission of <strong>${formatInr(payment?.amount)}</strong> (${escapeHtml(payment?.method)}). Our accounts team will verify bank realization and confirm shortly.`,
          detailsRows,
          ctaText: 'View Live Outstanding Ledger',
          ctaUrl: `${PORTAL_URL}/outstanding-ledger`,
        }),
      }
    : null;

  const adminMail = {
    subject: `[Accounts Alert] Payment ${payment?.status}: ${ledger?.shopName} (${formatInr(payment?.amount)})`,
    html: await renderBrandedEmail({
      previewText: `${ledger?.shopName} recorded ${formatInr(payment?.amount)} via ${payment?.method}`,
      headerSubtitle: 'Admin Accounts & Payment Verification Queue',
      bannerText: `PAYMENT ${String(payment?.status || '').toUpperCase()}: ${formatInr(payment?.amount)}`,
      bannerTone: isCleared ? 'teal' : 'amber',
      greeting: 'Payment Entry Recorded',
      introHtml: `A payment of <strong>${formatInr(payment?.amount)}</strong> was recorded for <strong>${escapeHtml(ledger?.shopName)}</strong>.`,
      detailsRows,
      ctaText: 'Verify in Admin Ledger Console',
      ctaUrl: ADMIN_URL,
    }),
  };

  return { userMail, adminMail };
}

async function buildPaymentVerificationEmail({ ledger, payment, serializedLedger, action }) {
  const isCleared = action === 'clear';
  const isBounced = action === 'bounce';
  const statusLabel = isCleared ? 'CLEARED & APPLIED' : isBounced ? 'CHEQUE BOUNCED' : 'PAYMENT REJECTED';
  const tone = isCleared ? 'teal' : 'red';

  const detailsRows = [
    { label: 'Payment ID', value: payment?.paymentId, bold: true, color: '#0c3d6c' },
    { label: 'Store / Chemist', value: ledger?.shopName, bold: true },
    { label: 'Amount', value: formatInr(payment?.amount), bold: true },
    { label: 'Method / Ref', value: `${payment?.method || 'Payment'} (${payment?.transactionRef || 'N/A'})` },
    { label: 'Verification Status', value: payment?.status, bold: true, color: isCleared ? '#0f766e' : '#b91c1c' },
    { label: 'Reason / Note', value: payment?.rejectionReason || payment?.notes || '' },
    { label: 'Updated Balance Due', value: formatInr(serializedLedger?.outstandingBalance ?? ledger?.outstandingBalance), bold: true, color: '#0c3d6c' },
    { label: 'Verified At', value: formatDateIst(payment?.verifiedAt || new Date()) },
  ];

  return {
    subject: `Payment ${isCleared ? 'Cleared' : isBounced ? 'Bounced Notice' : 'Rejected'}: ${formatInr(payment?.amount)} (${payment?.paymentId}) — Niyansh Pharma`,
    html: await renderBrandedEmail({
      previewText: `Payment ${payment?.paymentId} (${formatInr(payment?.amount)}) is now ${payment?.status}`,
      headerSubtitle: 'Niyansh Pharma • Payment Verification Update',
      bannerText: statusLabel,
      bannerTone: tone,
      greeting: `Dear ${ledger?.shopName || 'Pharmacy Partner'},`,
      introHtml: isCleared
        ? `Your payment of <strong>${formatInr(payment?.amount)}</strong> (${escapeHtml(payment?.paymentId)}) has been verified and credited to your ledger.`
        : `Your payment entry <strong>${escapeHtml(payment?.paymentId)}</strong> for <strong>${formatInr(payment?.amount)}</strong> could not be cleared (${escapeHtml(payment?.status)}). Please review the details below or contact accounts.`,
      detailsRows,
      ctaText: 'Open Outstanding Ledger',
      ctaUrl: `${PORTAL_URL}/outstanding-ledger`,
    }),
  };
}

async function buildLedgerStatementEmail({ ledger, serializedLedger }) {
  const invoices = Array.isArray(serializedLedger?.invoices) ? serializedLedger.invoices.slice(0, 12) : [];
  const invRows = invoices.map((inv) => [
    inv?.invoiceNumber || '-',
    inv?.date ? new Date(inv.date).toLocaleDateString('en-IN') : '-',
    formatInr(inv?.amount),
    formatInr(inv?.balance),
    inv?.status || 'Pending',
  ]);

  const detailsRows = [
    { label: 'Store / Chemist', value: ledger?.shopName, bold: true, color: '#0c3d6c' },
    { label: 'Registered Mobile', value: `+91 ${ledger?.retailerMobile || ''}` },
    { label: 'GSTIN', value: ledger?.gstin || 'N/A' },
    { label: 'Total Billed', value: formatInr(serializedLedger?.totalBilled ?? ledger?.totalBilled) },
    { label: 'Total Paid (Cleared)', value: formatInr(serializedLedger?.totalPaid ?? ledger?.totalPaid), color: '#0f766e', bold: true },
    { label: 'Pending Clearance', value: formatInr(serializedLedger?.pendingClearanceAmount || 0) },
    { label: 'Net Outstanding Due', value: formatInr(serializedLedger?.outstandingBalance ?? ledger?.outstandingBalance), bold: true, color: '#b91c1c' },
    { label: 'Credit Limit', value: formatInr(serializedLedger?.creditLimit ?? ledger?.creditLimit ?? 100000) },
    { label: 'Statement Generated', value: formatDateIst(new Date()) },
  ];

  return {
    subject: `Ledger Account Statement — ${ledger?.shopName} (Due: ${formatInr(serializedLedger?.outstandingBalance ?? ledger?.outstandingBalance)})`,
    html: await renderBrandedEmail({
      previewText: `Outstanding balance for ${ledger?.shopName}: ${formatInr(serializedLedger?.outstandingBalance ?? ledger?.outstandingBalance)}`,
      headerSubtitle: 'Niyansh Pharma • B2B Account Statement',
      bannerText: `LEDGER STATEMENT • NET DUE: ${formatInr(serializedLedger?.outstandingBalance ?? ledger?.outstandingBalance)}`,
      bannerTone: (serializedLedger?.outstandingBalance ?? 0) > 0 ? 'amber' : 'teal',
      greeting: `Account Statement for ${ledger?.shopName}`,
      introHtml: 'Please find your latest wholesale account statement summary and recent invoices below.',
      detailsRows,
      gridSectionTitle: invRows.length ? `Recent Invoices (Latest ${invRows.length})` : '',
      gridTable: invRows.length
        ? { headers: ['Invoice #', 'Date', 'Billed', 'Balance', 'Status'], rows: invRows, alignRightCols: [2, 3] }
        : null,
      ctaText: 'Pay / View Full Ledger Online',
      ctaUrl: `${PORTAL_URL}/outstanding-ledger`,
    }),
  };
}

async function buildServiceReplyEmail({
  serviceLabel = 'Wholesale Desk',
  recipientName = 'Valued Partner',
  subject = 'Response from Niyansh Pharma',
  message = '',
  statusLabel = '',
  refId = '',
}) {
  const safeMsgHtml = escapeHtml(message).replace(/\r?\n/g, '<br />');
  return {
    subject,
    html: await renderBrandedEmail({
      previewText: message.slice(0, 110),
      headerSubtitle: `Niyansh Pharma • ${serviceLabel}`,
      bannerText: statusLabel ? `${serviceLabel.toUpperCase()} • ${statusLabel.toUpperCase()}` : serviceLabel.toUpperCase(),
      bannerTone: 'blue',
      greeting: `Dear ${recipientName || 'Partner'},`,
      introHtml: `<div style="font-size:14px;line-height:1.7;color:#1e293b;">${safeMsgHtml}</div>`,
      detailsRows: refId
        ? [
            { label: 'Service Department', value: serviceLabel, bold: true },
            { label: 'Reference ID', value: refId, bold: true, color: '#0c3d6c' },
            ...(statusLabel ? [{ label: 'Current Status', value: statusLabel, bold: true, color: '#0f766e' }] : []),
          ]
        : [],
      ctaText: 'Visit Niyansh Pharma Portal',
      ctaUrl: PORTAL_URL,
    }),
  };
}

async function buildOrderCancelledEmails(order) {
  const portalOrdersUrl = `${PORTAL_URL}/retailer-dashboard?tab=orders`;
  const reasonText = String(order?.cancellationReason || '').trim() || 'No specific remark provided';
  const cancelledByLabel = `${order?.cancelledBy || 'Admin'}${order?.cancelledByName ? ` (${order.cancelledByName})` : ''}`;

  const detailsRows = [
    { label: 'Order Number', value: order?.orderNumber, bold: true, color: '#b91c1c' },
    { label: 'Store / Chemist', value: order?.shopName, bold: true },
    { label: 'Registered Mobile', value: order?.retailerMobile ? `+91 ${order.retailerMobile}` : '' },
    { label: 'Cancelled By', value: cancelledByLabel, bold: true },
    { label: 'Cancellation Reason', value: reasonText, bold: true, color: '#b91c1c' },
    { label: 'Cancelled At', value: formatDateIst(order?.cancelledAt || new Date()) },
    { label: 'Order Amount', value: formatInr(order?.grandTotal), bold: true },
  ];

  const userMail = order?.retailerEmail
    ? {
        to: order.retailerEmail,
        subject: `Order Cancelled: ${order.orderNumber} — Niyansh Pharma`,
        html: await renderBrandedEmail({
          previewText: `Order ${order.orderNumber} was cancelled. Reason: ${reasonText}`,
          headerSubtitle: 'Niyansh Pharma • Order Cancellation Notice',
          bannerText: `ORDER CANCELLED • ${order.orderNumber}`,
          bannerTone: 'red',
          greeting: `Dear ${order?.shopName || 'Partner'},`,
          introHtml: `Your wholesale order <strong>${escapeHtml(order?.orderNumber)}</strong> has been <strong>cancelled</strong> by <strong>${escapeHtml(cancelledByLabel)}</strong>.`,
          detailsRows,
          calloutTitle: 'Cancellation Remark / Reason',
          calloutHtml: `<strong>${escapeHtml(reasonText)}</strong><br/>Any unpaid ledger balance linked to this order has been automatically reversed. For assistance, call <strong>${SUPPORT_PHONE}</strong>.`,
          calloutTone: 'red',
          ctaText: 'View Your Orders',
          ctaUrl: portalOrdersUrl,
        }),
      }
    : null;

  const adminMail = {
    subject: `[Order Cancelled] ${order.orderNumber} — ${order.shopName}`,
    html: await renderBrandedEmail({
      previewText: `${order.orderNumber} cancelled by ${cancelledByLabel}: ${reasonText}`,
      headerSubtitle: 'Admin Order Cancellation Alert',
      bannerText: `CANCELLED BY ${String(order?.cancelledBy || 'ADMIN').toUpperCase()}`,
      bannerTone: 'red',
      greeting: `Order ${order?.orderNumber} Cancelled`,
      introHtml: `Wholesale order <strong>${escapeHtml(order?.orderNumber)}</strong> for <strong>${escapeHtml(order?.shopName)}</strong> was cancelled.`,
      detailsRows,
      calloutTitle: 'Cancellation Remark / Reason',
      calloutHtml: `<strong>${escapeHtml(reasonText)}</strong>`,
      calloutTone: 'red',
      ctaText: 'Open Orders in Admin',
      ctaUrl: `${ADMIN_URL}?tab=orders`,
    }),
  };

  return { userMail, adminMail };
}

module.exports = {
  renderBrandedEmail,
  buildEnquiryEmails,
  buildCareerEmails,
  buildOrderCreatedEmails,
  buildOrderDispatchTrackingEmail,
  buildOrderCancelledEmails,
  buildPaymentSubmittedEmails,
  buildPaymentVerificationEmail,
  buildLedgerStatementEmail,
  buildServiceReplyEmail,
};
