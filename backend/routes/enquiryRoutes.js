const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Enquiry = require('../models/Enquiry');
const User = require('../models/User');
const SiteSetting = require('../models/SiteSetting');
const { protect, adminOnly, checkPermission } = require('../middleware/authMiddleware');
const { turnstileMiddleware } = require('../utils/turnstile');
const { getJwtSecret } = require('../utils/jwtSecret');
const { logAuditEvent } = require('../utils/auditLogger');
const { dispatchEmail, dispatchUserAndAdminEmails } = require('../utils/emailService');
const { buildEnquiryEmails, buildServiceReplyEmail } = require('../utils/emailTemplates');

const SERVICE_ROUTING_MAP = {
  Manufacturing: 'manufacturing',
  Partner: 'partner',
  Supplier: 'supplier',
};

const DEFAULT_SERVICE_NOTIFY_EMAIL = {
  manufacturing: 'production@niyanshpharma.com',
  partner: 'marketing@niyanshpharma.com',
  supplier: 'sales@niyanshpharma.com',
};

// Public web forms under /api/enquiries that must carry a Turnstile token
const TURNSTILE_REQUIRED_TYPES = new Set([
  'General Enquiry',
  'Manufacturing',
  'Partner',
  'Supplier',
]);

const enquiryTurnstileGuard = (req, res, next) => {
  const enquiryType = req.body && req.body.type;
  const requireToken = TURNSTILE_REQUIRED_TYPES.has(enquiryType);
  return turnstileMiddleware({ requireToken })(req, res, next);
};

// @desc    Submit a new enquiry (general message, partner, supplier, or quote cart)
// @route   POST /api/enquiries
// @access  Public (Optional auth, required for Cart Quote purchases)
router.post('/', enquiryTurnstileGuard, async (req, res) => {
  try {
    const { type, name, phone, email, address, message, items, designation, attachment } = req.body;

    // Check for authorization token
    let user = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      try {
        const token = req.headers.authorization.split(' ')[1];
        const decoded = jwt.verify(token, getJwtSecret());
        user = await User.findById(decoded.id);
      } catch (err) {
        console.error('Token validation failed in enquiry:', err.message);
      }
    }

    // Force authentication ONLY for Cart Quote (wholesale purchases)
    if (type === 'Cart Quote' && !user) {
      return res.status(401).json({ message: 'Authentication is required to request a wholesale quote.' });
    }

    let cleanPhone = '';
    if (type === 'Newsletter') {
      if (!email || !email.includes('@')) {
        return res.status(400).json({ message: 'Valid email address is required for trade bulletin subscription' });
      }
      cleanPhone = phone ? phone.toString().replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '').slice(-10) : '9909923130';
      if (cleanPhone.length !== 10) cleanPhone = '9909923130';
    } else {
      if (!name || !phone) {
        return res.status(400).json({ message: 'Name and Phone number are required' });
      }

      cleanPhone = phone.toString().replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '').slice(-10);
      if (cleanPhone.length !== 10) {
        return res.status(400).json({ message: 'Phone number must contain exactly 10 numeric digits' });
      }
    }

    const enquiryData = {
      type,
      name,
      phone: cleanPhone,
      email: email ? email.toLowerCase().trim() : '',
      address,
      designation: designation ? designation.trim() : '',
      attachment: attachment ? attachment.trim() : '',
      message,
    };

    if (user) {
      enquiryData.user = user._id;
    }

    // If type is Cart Quote, we expect an array of items [{ product: id, quantity: number }]
    if (type === 'Cart Quote') {
      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: 'Quote items are required for Cart Quote' });
      }
      enquiryData.items = items;
    }

    const enquiry = new Enquiry(enquiryData);
    const createdEnquiry = await enquiry.save();
    
    // We populate the products in the response for verification
    const populatedEnquiry = await Enquiry.findById(createdEnquiry._id).populate('items.product');

    res.status(201).json({
      success: true,
      message: 'Enquiry submitted successfully',
      emailStatus: { queued: true },
      enquiry: populatedEnquiry,
    });

    // Dispatch responsive MJML confirmation to user + per-service lead alert email in background
    const targetEnquiry = populatedEnquiry || createdEnquiry;
    const fallbackUserEmail = user?.email || '';
    setImmediate(async () => {
      try {
        if (!targetEnquiry.email && fallbackUserEmail) {
          targetEnquiry.email = fallbackUserEmail;
        }

        const routeKey = SERVICE_ROUTING_MAP[targetEnquiry.type];
        let serviceRule = null;
        if (routeKey) {
          const setting = await SiteSetting.findOne({ key: 'services_email_routing' }).catch(() => null);
          serviceRule = setting?.value?.[routeKey] || null;
        }

        const { userMail, adminMail } = await buildEnquiryEmails(targetEnquiry);
        if (adminMail && routeKey) {
          adminMail.to = serviceRule?.notifyEmail || DEFAULT_SERVICE_NOTIFY_EMAIL[routeKey];
        }
        const allowUserAck = serviceRule ? serviceRule.autoAckUser !== false : true;

        await dispatchUserAndAdminEmails({
          userMail: allowUserAck ? userMail : null,
          adminMail,
        });
      } catch (mailErr) {
        console.warn('[Enquiry] Background email dispatch notice:', mailErr.message);
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @desc    Get all enquiries (admin dashboard view)
// @route   GET /api/enquiries
// @access  Private / Admin with canManageEnquiries
router.get('/', protect, adminOnly, checkPermission('canManageEnquiries'), async (req, res) => {
  try {
    const enquiries = await Enquiry.find()
      .populate('items.product')
      .sort({ createdAt: -1 });
    res.json(enquiries);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @desc    Update enquiry status
// @route   PUT /api/enquiries/:id
// @access  Private / Admin with canManageEnquiries
router.put('/:id', protect, adminOnly, checkPermission('canManageEnquiries'), async (req, res) => {
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) {
      return res.status(404).json({ message: 'Enquiry not found' });
    }
    
    enquiry.status = req.body.status || enquiry.status;
    const updatedEnquiry = await enquiry.save();
    
    const populated = await Enquiry.findById(updatedEnquiry._id).populate('items.product');
    res.json(populated);
  } catch (error) {
    res.status(400).json({ message: 'Error updating enquiry', error: error.message });
  }
});

// @desc    Send direct responsive reply email from Admin Services/Enquiries tab
// @route   POST /api/enquiries/:id/reply-email
// @access  Private / Admin with canManageEnquiries
router.post('/:id/reply-email', protect, adminOnly, checkPermission('canManageEnquiries'), async (req, res) => {
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry record not found' });
    }

    const recipient = String(req.body?.to || enquiry.email || '').trim().toLowerCase();
    if (!recipient || !recipient.includes('@')) {
      return res.status(400).json({ success: false, message: 'Valid recipient email address is required' });
    }

    const serviceLabelMap = {
      Manufacturing: 'Contract Manufacturing',
      Partner: 'Distribution & Supply',
      Supplier: 'Third Party Manufacturing',
    };
    const serviceLabel = serviceLabelMap[enquiry.type] || enquiry.type || 'Wholesale Desk';
    const refId = `NP-ENQ-${String(enquiry._id).slice(-6).toUpperCase()}`;
    const subject = String(req.body?.subject || `Update on your ${serviceLabel} Enquiry (${refId}) — Niyansh Pharma`).trim();
    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({ success: false, message: 'Email message content cannot be empty' });
    }

    const nextStatus = req.body?.nextStatus || (enquiry.status === 'Pending' ? 'Contacted' : enquiry.status);
    const mail = await buildServiceReplyEmail({
      serviceLabel,
      recipientName: enquiry.name || 'Partner',
      subject,
      message,
      statusLabel: nextStatus || enquiry.status,
      refId,
    });

    const mailRes = await dispatchEmail({
      to: recipient,
      subject: mail.subject,
      html: mail.html,
      relayPayload: { type: 'service_reply', enquiryId: String(enquiry._id), service: serviceLabel },
    });

    if (!mailRes?.success) {
      return res.status(502).json({
        success: false,
        emailSent: false,
        message: mailRes?.error || 'Failed to dispatch reply email',
      });
    }

    if (nextStatus) enquiry.status = nextStatus;
    enquiry.lastEmailedAt = new Date().toISOString();
    enquiry.lastEmailSubject = subject;
    enquiry.lastEmailMessage = message;
    enquiry.lastEmailTo = recipient;
    const saved = await enquiry.save();

    logAuditEvent({
      req,
      user: req.user,
      action: 'EMAIL_REPLY',
      category: 'ENQUIRY',
      targetId: String(enquiry._id),
      targetName: `${serviceLabel} • ${enquiry.name}`,
      details: `Sent reply email to ${recipient}: "${subject}"`,
    });

    return res.json({
      success: true,
      emailSent: true,
      method: mailRes.method,
      message: `Reply email sent to ${recipient}`,
      enquiry: saved,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Error sending reply email: ' + err.message });
  }
});

// @desc    Delete an enquiry
// @route   DELETE /api/enquiries/:id
// @access  Private / Admin with canManageEnquiries
router.delete('/:id', protect, adminOnly, checkPermission('canManageEnquiries'), async (req, res) => {
  try {
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) {
      return res.status(404).json({ message: 'Enquiry not found' });
    }
    
    await Enquiry.deleteOne({ _id: req.params.id });
    res.json({ message: 'Enquiry removed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
