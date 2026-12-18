const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Career = require('../models/Career');
const SiteSetting = require('../models/SiteSetting');
const cloudinary = require('../config/cloudinary');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { turnstileMiddleware } = require('../utils/turnstile');
const { logAuditEvent } = require('../utils/auditLogger');
const { dispatchEmail, dispatchUserAndAdminEmails } = require('../utils/emailService');
const { buildCareerEmails, buildServiceReplyEmail } = require('../utils/emailTemplates');

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, '../uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (err) {
  console.warn('Warning: Could not create upload directory:', err.message);
}

// Multer Config
const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    cb(null, `${file.fieldname}-${Date.now()}${path.extname(file.originalname)}`);
  },
});

function checkFileType(file, cb) {
  const allowedExtensions = /pdf|doc|docx|jpg|jpeg|png|webp/;
  const extname = allowedExtensions.test(path.extname(file.originalname).toLowerCase());
  const allowedMimeTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
    'image/jpeg',
    'image/jpg',
    'image/pjpeg',
    'image/png',
    'image/webp',
  ];
  const mimetype = allowedMimeTypes.includes(file.mimetype) || /pdf|msword|wordprocessingml|image\/(jpeg|jpg|png|webp)|octet-stream/i.test(file.mimetype);

  if (extname || mimetype) {
    return cb(null, true);
  } else {
    cb(new Error('Only PDF, Word (.doc, .docx), and Image (.jpg, .jpeg, .png, .webp) files are allowed!'));
  }
}

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: function (req, file, cb) {
    checkFileType(file, cb);
  },
});

// Middleware to handle multer errors gracefully
const handleUpload = (req, res, next) => {
  upload.single('resume')(req, res, function (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'File size exceeds limit (Max 10MB)' });
      }
      return res.status(400).json({ message: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ message: err.message || 'File upload failed' });
    }
    next();
  });
};

// @desc    Submit a job application
// @route   POST /api/careers
// @access  Public
// Note: handleUpload (multer) MUST run before turnstileMiddleware so req.body.turnstileToken is populated.
router.post('/', handleUpload, turnstileMiddleware(), async (req, res) => {
  try {
    const { name, email, phone, position, experience, coverLetter } = req.body;

    if (!name || !email || !phone || !position || !experience) {
      return res.status(400).json({ message: 'Please fill in all required fields' });
    }

    const cleanPhone = phone.toString().replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '').slice(-10);
    if (cleanPhone.length !== 10) {
      return res.status(400).json({ message: 'Phone number must contain exactly 10 numeric digits' });
    }

    let resumePath = '';
    if (req.file) {
      try {
        const uploadResult = await cloudinary.uploader.upload(req.file.path, {
          folder: 'niyansh/resumes',
          resource_type: 'auto',
        });
        if (uploadResult && uploadResult.secure_url) {
          resumePath = uploadResult.secure_url;
        }
      } catch (cloudErr) {
        console.warn('[Career] Cloudinary resume upload fallback:', cloudErr.message);
      }

      if (!resumePath) {
        try {
          if (req.file.size <= 2.5 * 1024 * 1024) {
            const buf = fs.readFileSync(req.file.path);
            const ext = path.extname(req.file.originalname).toLowerCase();
            let mime = req.file.mimetype || 'application/octet-stream';
            if (ext === '.pdf') mime = 'application/pdf';
            else if (ext === '.doc') mime = 'application/msword';
            else if (ext === '.docx') mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
            else if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg';
            else if (ext === '.png') mime = 'image/png';
            resumePath = `data:${mime};base64,${buf.toString('base64')}`;
          } else {
            resumePath = `/uploads/${req.file.filename}`;
          }
        } catch (_) {
          resumePath = `/uploads/${req.file.filename}`;
        }
      }

      if (resumePath && !resumePath.startsWith('/uploads/')) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
    }

    const careerData = {
      name,
      email: email.toLowerCase().trim(),
      phone: cleanPhone,
      position,
      experience,
      coverLetter,
      resumePath,
    };

    const career = new Career(careerData);
    const savedCareer = await career.save();

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully!',
      emailStatus: { queued: true },
      career: savedCareer,
    });

    setImmediate(async () => {
      try {
        const setting = await SiteSetting.findOne({ key: 'services_email_routing' }).catch(() => null);
        const careerRule = setting?.value?.career || null;
        const { userMail, adminMail } = await buildCareerEmails(savedCareer);
        if (adminMail) {
          adminMail.to = careerRule?.notifyEmail || 'career@niyanshpharma.com';
        }
        const allowUserAck = careerRule ? careerRule.autoAckUser !== false : true;
        await dispatchUserAndAdminEmails({
          userMail: allowUserAck ? userMail : null,
          adminMail,
        });
      } catch (mailErr) {
        console.warn('[Career] Background email dispatch notice:', mailErr.message);
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @desc    Get all applications (admin dashboard view)
// @route   GET /api/careers
// @access  Private / Admin
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const applications = await Career.find().sort({ createdAt: -1 });
    res.json(applications);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @desc    Update career application status
// @route   PUT /api/careers/:id
// @access  Private / Admin
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const career = await Career.findById(req.params.id);
    if (!career) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }
    if (req.body?.status) {
      career.status = String(req.body.status).trim();
    }
    const saved = await career.save();
    res.json({ success: true, career: saved });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Error updating application', error: error.message });
  }
});

// @desc    Send direct responsive reply email to Career applicant
// @route   POST /api/careers/:id/reply-email
// @access  Private / Admin
router.post('/:id/reply-email', protect, adminOnly, async (req, res) => {
  try {
    const career = await Career.findById(req.params.id);
    if (!career) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    const recipient = String(req.body?.to || career.email || '').trim().toLowerCase();
    if (!recipient || !recipient.includes('@')) {
      return res.status(400).json({ success: false, message: 'Valid applicant email is required' });
    }

    const refId = `NP-JOB-${String(career._id).slice(-6).toUpperCase()}`;
    const subject = String(req.body?.subject || `Update on your Application for ${career.position} (${refId}) — Niyansh Pharma`).trim();
    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({ success: false, message: 'Email message cannot be empty' });
    }

    const nextStatus = req.body?.nextStatus || career.status || 'Reviewed';
    const mail = await buildServiceReplyEmail({
      serviceLabel: 'Career With Us (HR Desk)',
      recipientName: career.name || 'Candidate',
      subject,
      message,
      statusLabel: nextStatus,
      refId,
    });

    const mailRes = await dispatchEmail({
      to: recipient,
      subject: mail.subject,
      html: mail.html,
      relayPayload: { type: 'career_reply', careerId: String(career._id) },
    });

    if (!mailRes?.success) {
      return res.status(502).json({
        success: false,
        emailSent: false,
        message: mailRes?.error || 'Failed to dispatch reply email',
      });
    }

    career.status = nextStatus;
    career.lastEmailedAt = new Date().toISOString();
    career.lastEmailSubject = subject;
    career.lastEmailMessage = message;
    career.lastEmailTo = recipient;
    const saved = await career.save();

    logAuditEvent({
      req,
      user: req.user,
      action: 'EMAIL_REPLY',
      category: 'CAREER',
      targetId: String(career._id),
      targetName: `${career.position} • ${career.name}`,
      details: `Sent HR email to ${recipient}: "${subject}"`,
    });

    return res.json({
      success: true,
      emailSent: true,
      method: mailRes.method,
      message: `Email sent to ${recipient}`,
      career: saved,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error sending email: ' + error.message });
  }
});

// @desc    Delete a career application
// @route   DELETE /api/careers/:id
// @access  Private / Admin
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const career = await Career.findById(req.params.id);
    if (!career) {
      return res.status(404).json({ message: 'Application not found' });
    }
    
    if (career.resumePath && !career.resumePath.startsWith('data:')) {
      const filename = path.basename(career.resumePath);
      const filePath = path.join(uploadDir, filename);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (e) {
          console.warn('Could not remove file:', filePath, e.message);
        }
      }
    }
    
    await Career.deleteOne({ _id: req.params.id });
    res.json({ message: 'Application removed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
