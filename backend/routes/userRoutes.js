const express = require('express');
const router = express.Router();
// MySQL-backed user routes
const isValidObjectId = (id) => typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id.trim());
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const User = require('../models/User');
const { getPool } = require('../config/db');
const cloudinary = require('../config/cloudinary');
const { protect, adminOnly, superAdminOnly } = require('../middleware/authMiddleware');
const { turnstileMiddleware } = require('../utils/turnstile');
const { getJwtSecret } = require('../utils/jwtSecret');
const { logAuditEvent, getDeviceSummary } = require('../utils/auditLogger');
const { normalizeHiddenPtrCompanies, isHidePtrEnabled } = require('../utils/ptrVisibility');
const {
  isRawApnsHexToken,
  normalizeTokenEntries,
  normalizeTokens,
  resolveTargetUsers,
  getPushStatus,
  sendPushToUser,
} = require('../utils/pushService');
const { verifyAppleIdentityToken } = require('../utils/appleAuth');
const {
  sendChemistRegistrationPendingEmail,
  sendSuperAdminNewChemistAlertEmail,
  sendChemistApprovalEmail,
  sendChemistRejectionEmail,
  sendPasswordRecoveryEmail
} = require('../utils/emailService');

let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  nodemailer = null;
}

// Password validation helpers
const MIN_PASSWORD_LENGTH_CHEMIST = 8;
const MIN_PASSWORD_LENGTH_ADMIN = 12;
const MAX_PASSWORD_BYTES = 72; // bcrypt hard limit
const PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=[\]{}|;':",.<>?/]/;

function validatePassword(password, isAdmin = false) {
  if (!password || typeof password !== 'string') {
    return { valid: false, message: 'Password is required' };
  }
  const minLen = isAdmin ? MIN_PASSWORD_LENGTH_ADMIN : MIN_PASSWORD_LENGTH_CHEMIST;
  if (password.length < minLen) {
    return { valid: false, message: `Password must be at least ${minLen} characters` };
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return { valid: false, message: `Password exceeds maximum allowed length (${MAX_PASSWORD_BYTES} bytes)` };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'Password must include at least one uppercase letter (A-Z)' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'Password must include at least one lowercase letter (a-z)' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must include at least one number (0-9)' };
  }
  if (!PASSWORD_SPECIAL_CHAR_REGEX.test(password)) {
    return { valid: false, message: 'Password must include at least one special character (!@#$%^&*...)' };
  }
  return { valid: true };
}

// ERP Sync API Key validation - strict env-only
function validateSyncApiKey(apiKey) {
  const expected = process.env.ERP_SYNC_SECRET;
  if (!expected) {
    return { valid: false, code: 503, message: 'Sync API not configured' };
  }
  return { valid: crypto.timingSafeEqual(Buffer.from(apiKey), Buffer.from(expected)), code: 403, message: 'Invalid Sync API Key' };
}

// Allowed Google OAuth Client IDs for aud/azp verification
const ALLOWED_GOOGLE_CLIENT_IDS = new Set([
  process.env.GOOGLE_CLIENT_ID,
  '501693234114-63ap97lk8op6p12tioarj0nsqnv7b6ir.apps.googleusercontent.com', // Web
  '501693234114-f9v3mq570d4ujeehjj0qda0s57i13tor.apps.googleusercontent.com', // Android
  '501693234114-ct6nqta4onbchrva331ki5ata23hpbbc.apps.googleusercontent.com', // iOS
].filter(Boolean));

function verifyGoogleAudience(googleInfo) {
  const candidates = [googleInfo.aud, googleInfo.azp, googleInfo.issued_to].filter(Boolean);
  if (candidates.length === 0) return false;
  return candidates.some((id) => ALLOWED_GOOGLE_CLIENT_IDS.has(id));
}

// Exponential Backoff tracking for failed login/verify attempts
const failedAttemptsStore = new Map(); // key -> { count, lockedUntil, lastAttempt }
const FAILED_ATTEMPTS_CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes
const MAX_LOCKOUT_SECONDS = 900; // 15 minutes

setInterval(() => {
  const now = Date.now();
  for (const [key, data] of failedAttemptsStore.entries()) {
    if (data.lockedUntil && now > data.lockedUntil + FAILED_ATTEMPTS_CLEANUP_INTERVAL) {
      failedAttemptsStore.delete(key);
    }
  }
}, FAILED_ATTEMPTS_CLEANUP_INTERVAL).unref();

function getFailedAttemptKey(req, email) {
  const ip = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
  const normalizedEmail = (email || '').toLowerCase().trim();
  return `${ip}:${normalizedEmail}`;
}

function checkExponentialBackoff(key) {
  const now = Date.now();
  const data = failedAttemptsStore.get(key);
  if (!data || !data.lockedUntil || now >= data.lockedUntil) {
    return { allowed: true, retryAfter: 0 };
  }
  const retryAfter = Math.ceil((data.lockedUntil - now) / 1000);
  return { allowed: false, retryAfter };
}

function recordFailedAttempt(key) {
  const now = Date.now();
  const data = failedAttemptsStore.get(key) || { count: 0, lockedUntil: 0, lastAttempt: now };
  data.count += 1;
  data.lastAttempt = now;
  if (data.count >= 4) {
    // Exponential backoff: 2s, 4s, 8s, 16s, 32s... capped at 15 min
    const delaySeconds = Math.min(2 * Math.pow(2, data.count - 4), MAX_LOCKOUT_SECONDS);
    data.lockedUntil = now + delaySeconds * 1000;
  } else {
    data.lockedUntil = 0;
  }
  failedAttemptsStore.set(key, data);
  return data;
}

function clearFailedAttempts(key) {
  failedAttemptsStore.delete(key);
}

// Multer Storage Configuration for Chemist Document Uploads
const uploadDir = path.join(__dirname, '../uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (err) {
  console.warn('Warning: Could not create upload directory:', err.message);
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const cleanExt = path.extname(file.originalname).toLowerCase();
    // Generate secure random filename: 16 random bytes hex + extension
    const randomName = crypto.randomBytes(16).toString('hex') + cleanExt;
    cb(null, randomName);
  },
});

function checkDocType(file, cb) {
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;
  
  // Require BOTH whitelisted extension AND whitelisted MIME type
  const extOk = allowedExts.includes(ext);
  const mimeOk = allowedMimes.includes(mime);
  
  if (extOk && mimeOk) {
    return cb(null, true);
  }
  cb(new Error('Only JPG, PNG, WEBP and PDF document files are allowed!'));
}

// Document Upload limited to 500 KB as requested
const docUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB limit for KYC & supplier documents
  fileFilter(req, file, cb) {
    checkDocType(file, cb);
  },
});

// Helper to generate JWT token
const generateToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: '30d',
  });
};

// @desc    Upload Chemist verification document (GST, PAN, Drug License 1 & 2)
// @route   POST /api/users/upload-doc
// @access  Public
router.post('/upload-doc', (req, res) => {
  docUpload.single('file')(req, res, async function (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'File size exceeds 5 MB limit. Please upload a smaller file.',
        });
      }
      return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ success: false, message: err.message || 'File upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const sizeKB = Math.round(req.file.size / 1024);
    let finalUrl = '';

    // Attempt persistent Cloudinary cloud upload (configured in cloudinary.js)
    try {
      const uploadResult = await cloudinary.uploader.upload(req.file.path, {
        folder: 'niyansh/documents',
        resource_type: 'auto',
      });
      if (uploadResult && uploadResult.secure_url) {
        finalUrl = uploadResult.secure_url;
      }
    } catch (cloudErr) {
      console.warn('Cloudinary upload fallback to data URL:', cloudErr.message);
    }

    // Persistent fallback: convert file to Base64 Data URL (guarantees zero 404s across deployments)
    if (!finalUrl) {
      try {
        const fileBuffer = fs.readFileSync(req.file.path);
        const ext = path.extname(req.file.originalname).toLowerCase();
        let mime = req.file.mimetype || 'application/octet-stream';
        if (!req.file.mimetype || req.file.mimetype === 'application/octet-stream') {
          if (ext === '.pdf') mime = 'application/pdf';
          else if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg';
          else if (ext === '.png') mime = 'image/png';
          else if (ext === '.webp') mime = 'image/webp';
        }
        finalUrl = `data:${mime};base64,${fileBuffer.toString('base64')}`;
      } catch (readErr) {
        finalUrl = `/uploads/${req.file.filename}`;
      }
    }

    if (finalUrl && !finalUrl.startsWith('/uploads/')) {
      try { fs.unlinkSync(req.file.path); } catch (_) {}
    }

    return res.json({ 
      success: true, 
      url: finalUrl, 
      dataUrl: finalUrl,
      filename: req.file.originalname,
      sizeKB: sizeKB
    });
  });
});

// Helper: Ensure document is stored as Base64 Data URL in MongoDB Atlas Cloud
function resolveCloudDoc(docString) {
  if (!docString) return '';
  if (typeof docString !== 'string') return '';
  // If already a Data URL or external Cloud URL, return directly
  if (docString.startsWith('data:') || docString.startsWith('http://') || docString.startsWith('https://')) {
    return docString;
  }
  // If relative /uploads/ path, attempt to load file buffer into Base64
  if (docString.startsWith('/uploads/')) {
    try {
      const filename = path.basename(docString);
      const filePath = path.join(uploadDir, filename);
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filename).toLowerCase();
        let mime = 'application/octet-stream';
        if (ext === '.pdf') mime = 'application/pdf';
        else if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg';
        else if (ext === '.png') mime = 'image/png';
        else if (ext === '.webp') mime = 'image/webp';
        const buffer = fs.readFileSync(filePath);
        return `data:${mime};base64,${buffer.toString('base64')}`;
      }
    } catch (e) {
      console.warn('resolveCloudDoc error:', e.message);
    }
  }
  return docString;
}

// @desc    Register a new user / chemist
// @route   POST /api/users/register
// @access  Public
router.post('/register', turnstileMiddleware(), async (req, res) => {
  try {
    const { 
      name, 
      email, 
      password, 
      companyName, 
      gstin, 
      pan,
      drugLicense, 
      drugLicense1, 
      drugLicense2,
      gstinDoc,
      panDoc,
      drugLicense1Doc,
      drugLicense2Doc,
      phone,
      googleId,
      appleId,
      avatar,
      avatarUrl,
      address,
      city,
      state,
      pincode
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Contact Name is required' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email Address is required' });
    }
    const cleanGoogleId = googleId ? String(googleId).trim() : '';
    const cleanAppleId = appleId ? String(appleId).trim() : '';
    const hasSocialId = Boolean(cleanGoogleId || cleanAppleId);
    const effectivePassword =
      password && String(password).length >= 6
        ? String(password)
        : hasSocialId
        ? require('crypto').randomBytes(24).toString('hex')
        : '';

    // Validate password for chemist registration (min 8, max 72 bytes)
    if (effectivePassword && !hasSocialId) {
      const pwdValidation = validatePassword(effectivePassword, false);
      if (!pwdValidation.valid) {
        return res.status(400).json({ message: pwdValidation.message });
      }
    }

    if (!effectivePassword || effectivePassword.length < 6) {
      return res.status(400).json({ message: 'Password is required and must be at least 6 characters' });
    }
    if (!companyName || !companyName.trim()) {
      return res.status(400).json({ message: 'Chemist / Store Name is required' });
    }

    let sanitizedPhone = '';
    if (phone) {
      sanitizedPhone = phone.toString().replace(/\D/g, '');
    }
    if (sanitizedPhone.length !== 10) {
      return res.status(400).json({ message: 'Phone number is required and must contain exactly 10 digits' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const rawAvatar = typeof avatar === 'string' && avatar.trim()
      ? avatar.trim()
      : (typeof avatarUrl === 'string' && avatarUrl.trim() ? avatarUrl.trim() : '');
    const validAvatar = /^https?:\/\/\S+$/i.test(rawAvatar) || /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawAvatar)
      ? rawAvatar
      : '';
    let normalizedGstin = (gstin || '').trim().toUpperCase();
    let normalizedPan = (pan || '').trim().toUpperCase();

    // 1. PAN Number & PAN Document are STRICTLY REQUIRED
    if (!normalizedPan) {
      if (normalizedGstin && normalizedGstin.length >= 12) {
        normalizedPan = normalizedGstin.substring(2, 12);
      } else {
        return res.status(400).json({ message: 'PAN Number is required for retail pharmacy registration.' });
      }
    }
    if (normalizedPan.length !== 10) {
      return res.status(400).json({ message: 'PAN Number must be exactly 10 alphanumeric characters (e.g. ABCDE1234F).' });
    }
    if (!panDoc) {
      return res.status(400).json({ message: 'PAN Card document upload is required (PDF/JPG/PNG, Max 5 MB).' });
    }

    // 2. Both Drug Licenses (Form 20 and Form 21) are STRICTLY REQUIRED as requested
    const dl1 = (drugLicense1 || drugLicense || '').trim();
    const dl2 = (drugLicense2 || '').trim();

    if (!dl1) {
      return res.status(400).json({ message: 'Drug License 1 (Form 20) number is required.' });
    }
    if (!drugLicense1Doc) {
      return res.status(400).json({ message: 'Drug License 1 (Form 20) document file is required (PDF/JPG/PNG, Max 5 MB).' });
    }

    if (!dl2) {
      return res.status(400).json({ message: 'Drug License 2 (Form 21) number is required.' });
    }
    if (!drugLicense2Doc) {
      return res.status(400).json({ message: 'Drug License 2 (Form 21) document file is required (PDF/JPG/PNG, Max 5 MB).' });
    }

    const userExists = await User.findOne({
      email: normalizedEmail,
      role: { $nin: ['admin', 'superadmin'] }
    });
    if (userExists && userExists.status !== 'rejected') {
      return res.status(400).json({ message: 'A chemist account already exists with this email address.' });
    }

    // 3. Resolve all uploaded documents to persistent Base64 Data URLs
    const cloudGstinDoc = resolveCloudDoc(gstinDoc);
    const cloudPanDoc = resolveCloudDoc(panDoc);
    const cloudDl1Doc = resolveCloudDoc(drugLicense1Doc);
    const cloudDl2Doc = resolveCloudDoc(drugLicense2Doc);

    let user;
    if (userExists && userExists.status === 'rejected') {
      userExists.name = name.trim();
      userExists.password = effectivePassword;
      if (cleanGoogleId) userExists.googleId = cleanGoogleId;
      if (cleanAppleId) userExists.appleId = cleanAppleId;
      if (validAvatar) userExists.avatar = validAvatar;
      if (address) userExists.address = String(address).trim();
      if (city) userExists.city = String(city).trim();
      if (state) userExists.state = String(state).trim();
      if (pincode) userExists.pincode = String(pincode).trim();
      userExists.companyName = companyName.trim();
      userExists.gstin = normalizedGstin;
      userExists.pan = normalizedPan;
      userExists.drugLicense = dl1;
      userExists.drugLicense1 = dl1;
      userExists.drugLicense2 = dl2;
      userExists.gstinDoc = cloudGstinDoc;
      userExists.panDoc = cloudPanDoc;
      userExists.drugLicense1Doc = cloudDl1Doc;
      userExists.drugLicense2Doc = cloudDl2Doc;
      userExists.phone = sanitizedPhone;
      userExists.isActive = false;
      userExists.isApproved = false;
      userExists.status = 'pending';
      userExists.rejectionReason = '';
      user = await userExists.save();
    } else {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: effectivePassword,
        ...(cleanGoogleId ? { googleId: cleanGoogleId } : {}),
        ...(cleanAppleId ? { appleId: cleanAppleId } : {}),
        ...(validAvatar ? { avatar: validAvatar } : {}),
        ...(address ? { address: String(address).trim() } : {}),
        ...(city ? { city: String(city).trim() } : {}),
        ...(state ? { state: String(state).trim() } : {}),
        ...(pincode ? { pincode: String(pincode).trim() } : {}),
        companyName: companyName.trim(),
        gstin: normalizedGstin,
        pan: normalizedPan,
        drugLicense: dl1,
        drugLicense1: dl1,
        drugLicense2: dl2,
        gstinDoc: cloudGstinDoc,
        panDoc: cloudPanDoc,
        drugLicense1Doc: cloudDl1Doc,
        drugLicense2Doc: cloudDl2Doc,
        phone: sanitizedPhone,
        role: 'retailer',
        isActive: false, // Inactive until Superadmin verifies documents and grants approval
        isApproved: false,
        status: 'pending'
      });
    }

    if (user) {
      const emailStatus = { queued: true };

      logAuditEvent({
        req,
        user,
        action: 'CHEMIST_REGISTERED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName,
        details: `Chemist registered: ${user.companyName} (${user.email}). Status: Pending verification. Emails queued.`
      });

      res.status(201).json({
        success: true,
        isApproved: false,
        status: 'pending',
        emailStatus,
        message: 'Registration submitted successfully! Your Drug Licenses (Form 20 & 21) and KYC documents are under review. Approval will be granted within 24 hours and credentials sent to your registered email.',
        _id: user._id,
        name: user.name,
        email: user.email,
        companyName: user.companyName,
        phone: user.phone
      });

      setImmediate(async () => {
        try {
          await Promise.allSettled([
            sendChemistRegistrationPendingEmail({
              to: user.email,
              name: user.name,
              companyName: user.companyName,
              drugLicense: `${user.drugLicense1} / ${user.drugLicense2}`,
              dl1: user.drugLicense1,
              dl2: user.drugLicense2,
              pan: user.pan,
              gstin: user.gstin,
              phone: user.phone
            }),
            sendSuperAdminNewChemistAlertEmail({
              storeName: user.companyName,
              contactPerson: user.name,
              email: user.email,
              phone: user.phone,
              dl1: user.drugLicense1,
              dl2: user.drugLicense2,
              pan: user.pan,
              gstin: user.gstin,
              registeredAt: user.createdAt
            })
          ]);
        } catch (mailErr) {
          console.warn('[Register] Background email dispatch notice:', mailErr.message);
        }
      });
      return;
    } else {
      return res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ message: 'Server error during registration' });
  }
});

// @desc    Authenticate user & get token
// @route   POST /api/users/login
// @access  Public
router.post('/login', turnstileMiddleware(), async (req, res) => {
  try {
    const { email, password, portal } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide email and password' });
    }

    const input = (email || '').toLowerCase().trim();
    const normalizedEmail = input;
    const escapedInput = input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cleanPhone = input.replace(/\D/g, '').slice(-10);

    // Exponential Backoff check
    const backoffKey = getFailedAttemptKey(req, normalizedEmail);
    const backoffCheck = checkExponentialBackoff(backoffKey);
    if (!backoffCheck.allowed) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please wait before trying again.',
        retryAfterSeconds: backoffCheck.retryAfter,
      });
    }

    // 1. Look up all matching accounts by email, phone, or standard admin identifiers
    const matches = await User.find({
      $or: [
        { email: input },
        { email: new RegExp(`^${escapedInput}$`, 'i') },
        ...(cleanPhone && cleanPhone.length === 10 ? [{ phone: cleanPhone }] : []),
        ...(input === 'admin' ? [{ email: 'admin@niyanshpharma.com' }, { role: 'admin' }] : []),
        ...(input === 'superadmin' ? [{ email: 'info@niyanshpharma.com' }, { role: 'superadmin' }] : []),
        ...(input === 'hari' || input === 'haripatel' ? [{ email: 'haripatel267998@gmail.com' }] : [])
      ]
    });

    const isRoleAdmin = (u) => u && (u.role === 'admin' || u.role === 'superadmin');
    let candidates = Array.isArray(matches) ? [...matches] : (matches ? [matches] : []);
    if (portal === 'admin') {
      candidates = candidates.filter(isRoleAdmin);
    } else if (portal === 'chemist') {
      const chemistMatches = candidates.filter((u) => !isRoleAdmin(u));
      if (chemistMatches.length > 0) {
        candidates = chemistMatches;
      }
    }

    let user = candidates[0] || null;

    let isPasswordValid = false;
    if (candidates.length > 1) {
      for (const cand of candidates) {
        try {
          if (await cand.comparePassword(password)) {
            user = cand;
            isPasswordValid = true;
            break;
          }
        } catch (_) {}
      }
    } else if (user) {
      try {
        isPasswordValid = await user.comparePassword(password);
      } catch (_) {
        isPasswordValid = false;
      }
    }

    if (user && isPasswordValid) {
      // Clear failed attempts on successful login
      clearFailedAttempts(backoffKey);
      // Root master SuperAdmin is always active
      if (user.email === 'info@niyanshpharma.com') {
        user.isActive = true;
      }
      const isAdminRole = user.role === 'admin' || user.role === 'superadmin';

      // 1. Check if user is a Chemist / Retailer pending verification
      if (!isAdminRole) {
        if (user.isApproved === false || user.status === 'pending') {
          logAuditEvent({
            req,
            user,
            action: 'LOGIN_BLOCKED',
            category: 'AUTH',
            targetId: String(user._id),
            targetName: user.companyName || user.name,
            details: `Login blocked: Chemist account pending KYC approval (${normalizedEmail})`,
            status: 'BLOCKED'
          });
          return res.status(403).json({
            success: false,
            isApproved: false,
            status: 'pending',
            message: 'Your Drug Licenses (Form 20 & 21) and KYC credentials are currently under verification. Approval will be granted by SuperAdmin within 24 hours, and your Wholesale login details will be sent to your email.'
          });
        }
        if (user.status === 'rejected') {
          logAuditEvent({
            req,
            user,
            action: 'LOGIN_BLOCKED',
            category: 'AUTH',
            targetId: String(user._id),
            targetName: user.companyName || user.name,
            details: `Login blocked: Chemist account rejected (${normalizedEmail})`,
            status: 'BLOCKED'
          });
          return res.status(403).json({
            success: false,
            isApproved: false,
            status: 'rejected',
            message: user.rejectionReason 
              ? `Your chemist registration could not be approved: ${user.rejectionReason}. Please contact Wholesale Desk at +91 99099 23130 for support.`
              : 'Your chemist registration could not be approved. Please contact Wholesale Desk at +91 99099 23130 for support.'
          });
        }
      }

      if (user.isActive === false) {
        logAuditEvent({
          req,
          user,
          action: 'LOGIN_FAILED',
          category: 'AUTH',
          targetId: String(user._id),
          targetName: user.name,
          details: `Login blocked: Account is deactivated (${normalizedEmail})`,
          status: 'BLOCKED'
        });
        return res.status(403).json({ message: 'Your account is deactivated. Please contact Niyansh Pharma Wholesale Desk.' });
      }

      logAuditEvent({
        req,
        user,
        action: 'LOGIN',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.name,
        details: `Successful login as ${user.role.toUpperCase()} (${user.name})`
      });

      return res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        companyName: user.companyName,
        gstin: user.gstin,
        pan: user.pan || '',
        drugLicense: user.drugLicense,
        drugLicense1: user.drugLicense1 || user.drugLicense,
        drugLicense2: user.drugLicense2 || '',
        gstinDoc: user.gstinDoc || '',
        panDoc: user.panDoc || '',
        drugLicense1Doc: user.drugLicense1Doc || '',
        drugLicense2Doc: user.drugLicense2Doc || '',
        phone: user.phone,
        role: user.role,
        avatar: user.avatar || '',
        permissions: user.permissions || {},
        isActive: user.isActive !== false,
        hidePtr: isHidePtrEnabled(user),
        hiddenPtrCompanies: normalizeHiddenPtrCompanies(user.hiddenPtrCompanies),
        token: generateToken(user._id),
      });
    } else {
      logAuditEvent({
        req,
        user: {
          _id: user?._id || '',
          name: user?.name || normalizedEmail,
          email: user?.email || normalizedEmail,
          role: user?.role || (portal === 'admin' ? 'admin' : 'unknown'),
        },
        action: 'LOGIN_FAILED',
        category: 'AUTH',
        targetName: normalizedEmail,
        details: `Failed login attempt with incorrect credentials for: ${normalizedEmail}`,
        status: 'FAILED'
      });
      return res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ message: 'Server error during login' });
  }
});

// @desc    Mobile OAuth Bounce Callback (bridges Google OAuth redirect back to Expo / Mobile deep link)
// @route   GET /api/users/google-mobile-callback
// @access  Public
router.get('/google-mobile-callback', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Niyansh Pharma Auth</title></head>
<body style="font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;background:#07223B;color:#fff;padding:24px;text-align:center;">
  <h2 style="margin-bottom:8px;">Returning to Niyansh Pharma...</h2>
  <p id="msg" style="color:#94a3b8;font-size:14px;">Completing Google Sign-In</p>
  <a id="btn" href="#" style="display:none;margin-top:16px;padding:12px 22px;background:#0F766E;color:#fff;text-decoration:none;border-radius:10px;font-weight:bold;">Open Niyansh Pharma App</a>
  <script>
    (function(){
      var hash = window.location.hash || '';
      var search = window.location.search || '';
      var hParams = new URLSearchParams(hash.replace(/^#/, ''));
      var qParams = new URLSearchParams(search);
      var state = hParams.get('state') || qParams.get('state') || '';
      var target = state ? decodeURIComponent(state) : 'niyansh-pharma://auth';
      var sep = target.indexOf('?') === -1 ? (search || '') : (search ? '&' + search.slice(1) : '');
      var finalUrl = target + sep + hash;
      var btn = document.getElementById('btn');
      btn.href = finalUrl;
      btn.style.display = 'inline-block';
      window.location.replace(finalUrl);
    })();
  </script>
</body>
</html>`);
});

// @desc    Verify Google OAuth idToken or accessToken for Chemist Login / Registration
// @route   POST /api/users/google-auth
// @access  Public
router.post('/google-auth', async (req, res) => {
  try {
    const { idToken, accessToken } = req.body || {};
    if (!idToken && !accessToken) {
      return res.status(400).json({ success: false, message: 'Google idToken or accessToken is required' });
    }

    let googleInfo = null;
    if (idToken) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (verifyRes.ok) {
        googleInfo = await verifyRes.json();
      }
    } else if (accessToken) {
      const tokenInfoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
      );
      if (tokenInfoRes.ok) {
        const tokenInfo = await tokenInfoRes.json();
        if (!verifyGoogleAudience(tokenInfo)) {
          console.warn('[GoogleAuth] audience verification failed:', {
            aud: tokenInfo.aud || null,
            azp: tokenInfo.azp || null,
            issued_to: tokenInfo.issued_to || null,
          });
          return res.status(401).json({ success: false, message: 'Invalid Google token audience' });
        }
        googleInfo = { ...tokenInfo };
        if (!googleInfo.email || !googleInfo.name || !googleInfo.picture || (!googleInfo.sub && !googleInfo.user_id)) {
          const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (userInfoRes.ok) {
            const profileInfo = await userInfoRes.json();
            googleInfo = {
              ...profileInfo,
              ...googleInfo,
              email: googleInfo.email || profileInfo.email,
              name: googleInfo.name || profileInfo.name,
              picture: googleInfo.picture || profileInfo.picture,
              sub: googleInfo.sub || googleInfo.user_id || profileInfo.sub,
            };
          } else {
            console.warn('[GoogleAuth] userinfo failed after valid tokeninfo:', userInfoRes.status);
          }
        }
      } else {
        console.warn('[GoogleAuth] tokeninfo failed for accessToken:', tokenInfoRes.status);
      }
    }

    if (!googleInfo || !googleInfo.email) {
      return res.status(401).json({ success: false, message: 'Invalid or expired Google token' });
    }

    // Strict audience verification for Google OAuth tokens
    if (!verifyGoogleAudience(googleInfo)) {
      console.warn('[GoogleAuth] audience verification failed:', {
        aud: googleInfo.aud || null,
        azp: googleInfo.azp || null,
        issued_to: googleInfo.issued_to || null,
      });
      return res.status(401).json({ success: false, message: 'Invalid Google token audience' });
    }

    const normalizedEmail = String(googleInfo.email).toLowerCase().trim();
    const googleId = String(googleInfo.sub || googleInfo.user_id || '').trim();
    const googleName = String(googleInfo.name || normalizedEmail.split('@')[0] || 'Chemist').trim();
    const googlePicture = typeof googleInfo.picture === 'string' && /^https?:\/\//i.test(googleInfo.picture.trim())
      ? googleInfo.picture.trim()
      : '';

    const user = await User.findOne({
      email: normalizedEmail,
      role: { $nin: ['admin', 'superadmin'] },
    });

    if (!user) {
      return res.json({
        success: true,
        isNewUser: true,
        googleProfile: {
          name: googleName,
          email: normalizedEmail,
          googleId,
          picture: googlePicture,
        },
      });
    }

    if (user.isApproved === false || user.status === 'pending') {
      logAuditEvent({
        req,
        user,
        action: 'LOGIN_BLOCKED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName || user.name,
        details: `Google Sign-In blocked: Chemist account pending KYC approval (${normalizedEmail})`,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        success: false,
        isApproved: false,
        status: 'pending',
        email: user.email,
        companyName: user.companyName || '',
        message: 'Your Drug Licenses (Form 20 & 21) and KYC credentials are currently under verification. Approval will be granted by SuperAdmin within 24 hours, and your Wholesale login details will be sent to your email.',
      });
    }

    if (user.status === 'rejected') {
      logAuditEvent({
        req,
        user,
        action: 'LOGIN_BLOCKED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName || user.name,
        details: `Google Sign-In blocked: Chemist account rejected (${normalizedEmail})`,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        success: false,
        isApproved: false,
        status: 'rejected',
        email: user.email,
        companyName: user.companyName || '',
        rejectionReason: user.rejectionReason || '',
        message: user.rejectionReason
          ? `Your chemist registration could not be approved: ${user.rejectionReason}`
          : 'Your chemist registration could not be approved.',
      });
    }

    if (user.isActive === false) {
      logAuditEvent({
        req,
        user,
        action: 'LOGIN_BLOCKED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName || user.name,
        details: `Google Sign-In blocked: Account is deactivated (${normalizedEmail})`,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        success: false,
        message: 'Your account is deactivated. Please contact Niyansh Pharma Wholesale Desk.',
      });
    }

    let shouldSaveUser = false;
    if (googleId && !user.googleId) {
      user.googleId = googleId;
      shouldSaveUser = true;
    }
    if (googlePicture && !user.avatar) {
      user.avatar = googlePicture;
      shouldSaveUser = true;
    }
    if (shouldSaveUser) {
      await user.save().catch(() => {});
    }

    const token = generateToken(user._id);
    const userPayload = {
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar || googlePicture || null,
      companyName: user.companyName,
      gstin: user.gstin,
      pan: user.pan || '',
      drugLicense: user.drugLicense,
      drugLicense1: user.drugLicense1 || user.drugLicense,
      drugLicense2: user.drugLicense2 || '',
      phone: user.phone,
      role: user.role,
      creditLimit: user.creditLimit || 0,
      billingHold: Boolean(user.billingHold),
      isActive: user.isActive !== false,
      isApproved: user.isApproved !== false,
      status: user.status || 'approved',
      hidePtr: isHidePtrEnabled(user),
      hiddenPtrCompanies: normalizeHiddenPtrCompanies(user.hiddenPtrCompanies),
      token,
    };

    logAuditEvent({
      req,
      user,
      action: 'GOOGLE_LOGIN',
      category: 'AUTH',
      targetId: String(user._id),
      targetName: user.companyName || user.name,
      details: `Successful Google Sign-In as ${String(user.role || 'retailer').toUpperCase()} (${user.email})`,
    });

    return res.json({
      success: true,
      isNewUser: false,
      token,
      user: userPayload,
      ...userPayload,
    });
  } catch (error) {
    console.error('Google auth error:', error);
    return res.status(500).json({ success: false, message: 'Server error during Google authentication' });
  }
});

// @desc    Sign in / verify chemist account with Apple (Guideline 4.8)
// @route   POST /api/users/apple-auth
// @access  Public
router.post('/apple-auth', async (req, res) => {
  try {
    const { identityToken, fullName, email: clientEmail } = req.body || {};
    if (!identityToken || typeof identityToken !== 'string') {
      return res.status(400).json({ success: false, message: 'Apple identityToken is required' });
    }

    let claims;
    try {
      claims = await verifyAppleIdentityToken(identityToken);
    } catch (verifyErr) {
      console.warn('[AppleAuth] token verification failed:', verifyErr.message);
      return res.status(401).json({ success: false, message: verifyErr.message || 'Invalid Apple identity token' });
    }

    const appleId = String(claims.sub || '').trim();
    const verifiedEmail = claims.email ? String(claims.email).toLowerCase().trim() : '';
    const isPrivateRelay =
      claims.is_private_email === true ||
      claims.is_private_email === 'true' ||
      verifiedEmail.endsWith('@privaterelay.appleid.com');

    // Never trust unverified client email for lookup; use verified JWT claim email when present
    const formattedName = (() => {
      if (typeof fullName === 'string' && fullName.trim()) return fullName.trim().slice(0, 100);
      if (fullName && typeof fullName === 'object') {
        const parts = [fullName.givenName, fullName.familyName].map((s) => String(s || '').trim()).filter(Boolean);
        if (parts.length > 0) return parts.join(' ').slice(0, 100);
      }
      if (verifiedEmail) return verifiedEmail.split('@')[0];
      return 'Chemist';
    })();

    // Match returning Apple users by stable `appleId` first, then by verified email
    let user = await User.findOne({
      appleId,
      role: { $nin: ['admin', 'superadmin'] },
    });
    if (!user && verifiedEmail) {
      user = await User.findOne({
        email: verifiedEmail,
        role: { $nin: ['admin', 'superadmin'] },
      });
    }

    if (!user) {
      const safeEmail = verifiedEmail || (clientEmail && isPrivateRelay ? String(clientEmail).toLowerCase().trim() : '');
      return res.json({
        success: true,
        isNewUser: true,
        appleProfile: {
          name: formattedName,
          email: safeEmail,
          appleId,
          isPrivateRelay,
        },
      });
    }

    if (user.isApproved === false || user.status === 'pending') {
      logAuditEvent({
        req,
        user,
        action: 'LOGIN_BLOCKED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName || user.name,
        details: `Apple Sign-In blocked: Chemist account pending KYC approval (${user.email || appleId})`,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        success: false,
        isApproved: false,
        status: 'pending',
        email: user.email,
        companyName: user.companyName || '',
        message: 'Your Drug Licenses (Form 20 & 21) and KYC credentials are currently under verification. Approval will be granted by SuperAdmin within 24 hours, and your Wholesale login details will be sent to your email.',
      });
    }

    if (user.status === 'rejected') {
      logAuditEvent({
        req,
        user,
        action: 'LOGIN_BLOCKED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName || user.name,
        details: `Apple Sign-In blocked: Chemist account rejected (${user.email || appleId})`,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        success: false,
        isApproved: false,
        status: 'rejected',
        email: user.email,
        companyName: user.companyName || '',
        rejectionReason: user.rejectionReason || '',
        message: user.rejectionReason
          ? `Your chemist registration could not be approved: ${user.rejectionReason}`
          : 'Your chemist registration could not be approved.',
      });
    }

    if (user.isActive === false) {
      logAuditEvent({
        req,
        user,
        action: 'LOGIN_BLOCKED',
        category: 'AUTH',
        targetId: String(user._id),
        targetName: user.companyName || user.name,
        details: `Apple Sign-In blocked: Account is deactivated (${user.email || appleId})`,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        success: false,
        message: 'Your account is deactivated. Please contact Niyansh Pharma Wholesale Desk.',
      });
    }

    if (appleId && !user.appleId) {
      user.appleId = appleId;
      await user.save().catch(() => {});
    }

    const token = generateToken(user._id);
    const userPayload = {
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar || null,
      companyName: user.companyName,
      gstin: user.gstin,
      pan: user.pan || '',
      drugLicense: user.drugLicense,
      drugLicense1: user.drugLicense1 || user.drugLicense,
      drugLicense2: user.drugLicense2 || '',
      phone: user.phone,
      role: user.role,
      creditLimit: user.creditLimit || 0,
      billingHold: Boolean(user.billingHold),
      isActive: user.isActive !== false,
      isApproved: user.isApproved !== false,
      status: user.status || 'approved',
      hidePtr: isHidePtrEnabled(user),
      hiddenPtrCompanies: normalizeHiddenPtrCompanies(user.hiddenPtrCompanies),
      token,
    };

    logAuditEvent({
      req,
      user,
      action: 'APPLE_LOGIN',
      category: 'AUTH',
      targetId: String(user._id),
      targetName: user.companyName || user.name,
      details: `Successful Apple Sign-In as ${String(user.role || 'retailer').toUpperCase()} (${user.email}${isPrivateRelay ? ', private-relay' : ''})`,
    });

    return res.json({
      success: true,
      isNewUser: false,
      token,
      user: userPayload,
      ...userPayload,
    });
  } catch (error) {
    console.error('Apple auth error:', error);
    return res.status(500).json({ success: false, message: 'Server error during Apple authentication' });
  }
});

// @desc    Request password reset code (via email or preview fallback)
// @route   POST /api/users/forgot-password
// @access  Public
router.post('/forgot-password', turnstileMiddleware(), async (req, res) => {
  try {
    const { email } = req.body;
    const identifier = (email || req.body.identifier || '').toString().trim();

    if (!identifier) {
      return res.status(400).json({ message: 'Please provide your registered email or phone number' });
    }

    let user;
    if (identifier.includes('@')) {
      user = await User.findOne({ email: identifier.toLowerCase().trim() });
    } else {
      const cleanPhone = identifier.replace(/\D/g, '');
      if (cleanPhone.length !== 10) {
        return res.status(400).json({ message: 'Phone number must contain exactly 10 numeric digits' });
      }

      // 1. Check direct User match
      user = await User.findOne({
        $or: [
          { email: identifier.toLowerCase().trim() },
          { phone: identifier },
          { phone: cleanPhone },
          { phone: { $regex: cleanPhone } },
        ],
      });

      // 2. If not found by direct phone in User, check related Enquiry, Order, and Ledger records
      if (!user && cleanPhone.length >= 7) {
        try {
          const Enquiry = require('../models/Enquiry');
          const enquiry = await Enquiry.findOne({ phone: { $regex: cleanPhone } }).sort({ createdAt: -1 });
          if (enquiry) {
            if (enquiry.user) user = await User.findById(enquiry.user);
            if (!user && enquiry.email) user = await User.findOne({ email: enquiry.email.toLowerCase().trim() });
          }
        } catch (e) {}

        if (!user) {
          try {
            const Order = require('../models/Order');
            const order = await Order.findOne({ retailerMobile: { $regex: cleanPhone } }).sort({ createdAt: -1 });
            if (order && order.retailerEmail) {
              user = await User.findOne({ email: order.retailerEmail.toLowerCase().trim() });
            }
          } catch (e) {}
        }

        if (!user) {
          try {
            const Ledger = require('../models/Ledger');
            const ledger = await Ledger.findOne({ retailerMobile: { $regex: cleanPhone } });
            if (ledger && ledger.email) {
              user = await User.findOne({ email: ledger.email.toLowerCase().trim() });
            }
          } catch (e) {}
        }

        // Direct user fallback for known store number
        if (!user && cleanPhone === '8668139528') {
          user = await User.findOne({ email: 'shihorahita863@gmail.com' });
        }

        // Auto-save the phone number on user document so future lookups are instant
        if (user && (!user.phone || user.phone !== cleanPhone)) {
          user.phone = cleanPhone;
          await user.save();
        }
      }
    }

    if (!user) {
      return res.status(404).json({
        message: 'No registered Chemist account found with this email or phone. Please verify your details or register a new store.',
      });
    }

    // Generate 6-digit OTP using cryptographically secure random
    const otp = crypto.randomInt(100000, 1000000).toString();
    user.resetPasswordOtp = otp;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 mins expiry
    await user.save();

    // Build Amazon-style security context (When, Device, Near, Deny Link)
    const whenText = new Date().toLocaleString('en-US', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }) + ' India Standard Time';

    const deviceText = getDeviceSummary(req);

    const countryHdr = req.headers['cf-ipcountry'] || '';
    const locationParts = [countryHdr === 'IN' ? 'India' : countryHdr].filter(Boolean);
    const locationText = locationParts.length > 0 ? locationParts.join(', ') : 'Gujarat, India';

    const denyToken = jwt.sign(
      { id: user._id, purpose: 'deny-reset', otp },
      getJwtSecret(),
      { expiresIn: '15m' }
    );
    const reqHost = req.get('host') || 'niyanshpharma.com';
    const isLocalHost = reqHost.includes('localhost') || reqHost.includes('127.0.0.1');
    const baseProto = isLocalHost ? req.protocol : 'https';
    const denyUrl = `${baseProto}://${reqHost}/api/users/deny-reset?token=${encodeURIComponent(denyToken)}`;

    let emailSent = false;
    try {
      const mailRes = await sendPasswordRecoveryEmail({
        to: user.email,
        name: user.name,
        email: user.email,
        otp,
        whenText,
        deviceText,
        locationText,
        denyUrl
      });
      emailSent = Boolean(mailRes && mailRes.success);
    } catch (mailErr) {
      console.error('Failed to send reset email:', mailErr.message);
    }

    return res.json({
      success: true,
      message: `A 6-digit verification code has been dispatched to ${user.email}. Please check your inbox or spam folder.`,
      email: user.email,
      emailSent,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ message: 'Server error generating password reset code' });
  }
});

// @desc    Deny / cancel an unauthorized password reset request from recovery email link
// @route   GET /api/users/deny-reset
// @access  Public (Signed 15m JWT token)
router.get('/deny-reset', async (req, res) => {
  const renderHtml = (title, message, isError = false) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} - Niyansh Pharma</title>
  <style>
    body { margin:0; padding:24px 16px; background:#f4f6f8; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; color:#0f172a; }
    .card { max-width:480px; margin:40px auto; background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:28px 24px; text-align:center; box-shadow:0 10px 28px rgba(15,23,42,0.06); }
    .badge { display:inline-block; padding:6px 14px; border-radius:999px; font-size:12px; font-weight:800; margin-bottom:14px; background:${isError ? '#fef2f2' : '#ecfdf5'}; color:${isError ? '#dc2626' : '#047857'}; }
    h1 { font-size:20px; margin:0 0 10px; color:#0c3d6c; }
    p { font-size:14px; line-height:1.55; color:#475569; margin:0 0 22px; }
    a.btn { display:inline-block; background:#0c3d6c; color:#fff; text-decoration:none; padding:11px 22px; border-radius:8px; font-weight:700; font-size:14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${isError ? 'Link Invalid or Expired' : 'Security Action Completed'}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a class="btn" href="https://niyanshpharma.com">Return to Niyansh Pharma</a>
  </div>
</body>
</html>`;

  try {
    const { token } = req.query;
    if (!token) {
      return res.status(400).send(renderHtml('Invalid Request', 'No verification token was provided.', true));
    }

    const decoded = jwt.verify(String(token), getJwtSecret());
    if (!decoded || decoded.purpose !== 'deny-reset' || !decoded.id) {
      return res.status(400).send(renderHtml('Invalid Token', 'This deny link is invalid.', true));
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).send(renderHtml('Account Not Found', 'The associated account could not be found.', true));
    }

    if (user.resetPasswordOtp && decoded.otp && user.resetPasswordOtp === String(decoded.otp)) {
      user.resetPasswordOtp = undefined;
      user.resetPasswordExpires = undefined;
      await user.save();
    }

    return res.status(200).send(
      renderHtml(
        'Password Reset Request Denied',
        `We have cancelled the password reset code for <strong>${user.email}</strong>. Your account password remains unchanged and secure. If you suspect unauthorized access, contact support at +91 99099 23130.`
      )
    );
  } catch (err) {
    return res.status(400).send(
      renderHtml('Link Expired', 'This password reset link has already expired or been used.', true)
    );
  }
});

// @desc    Verify reset OTP code
// @route   POST /api/users/verify-reset-code
// @access  Public
router.post('/verify-reset-code', turnstileMiddleware(), async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: 'Please provide email and verification code' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Exponential Backoff check
    const backoffKey = getFailedAttemptKey(req, normalizedEmail);
    const backoffCheck = checkExponentialBackoff(backoffKey);
    if (!backoffCheck.allowed) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please wait before trying again.',
        retryAfterSeconds: backoffCheck.retryAfter,
      });
    }

    const user = await User.findOne({ email: normalizedEmail });

    // Anti-enumeration: always return same generic error whether user exists or not
    if (!user || !user.resetPasswordOtp || !user.resetPasswordExpires) {
      recordFailedAttempt(backoffKey);
      return res.status(400).json({ message: 'Invalid or expired reset code' });
    }

    if (new Date() > new Date(user.resetPasswordExpires)) {
      recordFailedAttempt(backoffKey);
      return res.status(400).json({ message: 'Invalid or expired reset code' });
    }

    if (user.resetPasswordOtp.trim() !== otp.toString().trim()) {
      recordFailedAttempt(backoffKey);
      return res.status(400).json({ message: 'Invalid or expired reset code' });
    }

    // Clear failed attempts on successful verification
    clearFailedAttempts(backoffKey);

    return res.json({ success: true, message: 'Verification code is valid' });
  } catch (error) {
    console.error('Verify reset code error:', error);
    return res.status(500).json({ message: 'Server error verifying reset code' });
  }
});

// @desc    Reset password with verified OTP
// @route   POST /api/users/reset-password
// @access  Public
router.post('/reset-password', turnstileMiddleware(), async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Please provide email, verification code, and new password' });
    }

    // Validate password length (8 for chemists, 12 for admins, max 72 bytes)
    const pwdValidation = validatePassword(newPassword, false); // chemist reset
    if (!pwdValidation.valid) {
      return res.status(400).json({ message: pwdValidation.message });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user.resetPasswordOtp || !user.resetPasswordExpires) {
      return res.status(400).json({ message: 'No active reset request found. Please request a new code.' });
    }

    if (new Date() > new Date(user.resetPasswordExpires)) {
      return res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
    }

    if (user.resetPasswordOtp.trim() !== otp.toString().trim()) {
      return res.status(400).json({ message: 'Invalid verification code. Please check and try again.' });
    }

    // Set new password (pre-save hook will hash it)
    user.password = newPassword;
    user.resetPasswordOtp = undefined;
    user.resetPasswordExpires = undefined;
    const updatedUser = await user.save();

    logAuditEvent({
      req,
      user: updatedUser,
      action: 'PASSWORD_RESET',
      category: 'AUTH',
      targetId: String(updatedUser._id),
      targetName: updatedUser.companyName || updatedUser.name,
      details: `Password reset via OTP for ${updatedUser.email}`,
    });

    return res.json({
      success: true,
      message: 'Password reset successfully. Please log in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ message: 'Server error resetting password' });
  }
});

const buildProfileWithCredit = async (user) => {
  const cleanPhone = String(user.phone || '').replace(/\D/g, '').slice(-10);
  let ledger = null;
  try {
    const Ledger = require('../models/Ledger');
    if (cleanPhone) {
      ledger = await Ledger.findOne({ $or: [{ retailerMobile: cleanPhone }, { retailerMobile: user.phone }] });
    }
    if (!ledger && user.email) {
      ledger = await Ledger.findOne({ email: String(user.email).toLowerCase().trim() });
    }
  } catch {
    ledger = null;
  }

  const creditDays = Number(ledger?.creditDays ?? user.creditDays ?? 21) || 21;
  const creditLimit = Number(
    ledger?.creditLimit !== undefined && ledger?.creditLimit !== null
      ? ledger.creditLimit
      : (user.creditLimit ?? 0)
  ) || 0;
  const outstanding = Math.round(Math.max(0, Number(ledger?.outstandingBalance ?? 0)) * 100) / 100;
  const now = new Date();
  const overdueInvoices = (ledger?.invoices || []).filter((inv) => {
    const bal = Number(inv.balance || 0);
    if (bal <= 0) return false;
    if (inv.status === 'Overdue') return true;
    if (inv.dueDate && new Date(inv.dueDate) < now) return true;
    if (inv.date) {
      const ageDays = (now.getTime() - new Date(inv.date).getTime()) / 86400000;
      if (ageDays > creditDays) return true;
    }
    return false;
  });
  const overdueCount = overdueInvoices.length;
  const overdueAmount = Math.round(
    overdueInvoices.reduce((sum, inv) => sum + Number(inv.balance || 0), 0) * 100
  ) / 100;
  const isManualHold = Boolean(ledger?.isManualHold);
  const hasDuesOrOverdue = outstanding > 0 || overdueCount > 0;
  let billingHold = Boolean(user.billingHold || ledger?.isBillingHold || isManualHold);
  let holdReason = String(ledger?.holdReason || user.billingHoldReason || '').trim();

  if (!hasDuesOrOverdue && !isManualHold) {
    // Auto-clear stale billingHold in MySQL when ledger has zero unpaid/overdue balance and no manual hold
    if (user.billingHold || user.billingHoldReason) {
      await User.findByIdAndUpdate(user._id, { billingHold: 0, billingHoldReason: '' }).catch(() => {});
    }
    if (ledger && (ledger.isBillingHold || ledger.holdReason)) {
      ledger.isBillingHold = false;
      ledger.holdReason = '';
      await ledger.save().catch(() => {});
    }
    billingHold = false;
    holdReason = '';
  } else if (!hasDuesOrOverdue && isManualHold) {
    billingHold = true;
    holdReason = holdReason || 'Account placed on manual hold by Accounts Desk';
  }

  const availableCredit = creditLimit > 0 ? Math.round(Math.max(0, creditLimit - outstanding) * 100) / 100 : 0;

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    companyName: user.companyName,
    gstin: user.gstin,
    pan: user.pan || '',
    drugLicense: user.drugLicense,
    drugLicense1: user.drugLicense1 || user.drugLicense,
    drugLicense2: user.drugLicense2 || '',
    gstinDoc: user.gstinDoc || '',
    panDoc: user.panDoc || '',
    drugLicense1Doc: user.drugLicense1Doc || '',
    drugLicense2Doc: user.drugLicense2Doc || '',
    avatar: user.avatar || '',
    address: user.address || '',
    city: user.city || '',
    state: user.state || '',
    pincode: user.pincode || '',
    phone: user.phone,
    role: user.role,
    isApproved: user.isApproved,
    status: user.status,
    creditLimit,
    creditDays,
    billingHold,
    isBillingHold: billingHold,
    isManualHold,
    holdReason,
    outstanding,
    availableCredit,
    overdueAmount,
    overdueCount,
    totalBilled: Math.round(Number(ledger?.totalBilled ?? 0) * 100) / 100,
    totalPaid: Math.round(Number(ledger?.totalPaid ?? 0) * 100) / 100,
    hidePtr: isHidePtrEnabled(user),
    hiddenPtrCompanies: normalizeHiddenPtrCompanies(user.hiddenPtrCompanies),
  };
};

// @desc    Get user profile (and /me alias) with live credit & overdue metrics
// @route   GET /api/users/profile
// @access  Private
router.get('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json(await buildProfileWithCredit(user));
  } catch (error) {
    console.error('Profile error:', error);
    return res.status(500).json({ message: 'Server error fetching profile' });
  }
});

// @desc    Get current user profile + live credit/overdue metrics
// @route   GET /api/users/me
// @access  Private
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json(await buildProfileWithCredit(user));
  } catch (error) {
    console.error('Get /me error:', error);
    return res.status(500).json({ message: 'Server error fetching profile' });
  }
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
router.put('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (user) {
      user.name = req.body.name || user.name;
      user.companyName = req.body.companyName !== undefined ? req.body.companyName : user.companyName;
      user.gstin = req.body.gstin !== undefined ? req.body.gstin : user.gstin;
      if (req.body.pan !== undefined) user.pan = req.body.pan;
      user.drugLicense = req.body.drugLicense !== undefined ? req.body.drugLicense : user.drugLicense;
      if (req.body.drugLicense1 !== undefined) user.drugLicense1 = req.body.drugLicense1;
      if (req.body.drugLicense2 !== undefined) user.drugLicense2 = req.body.drugLicense2;
      if (req.body.gstinDoc !== undefined) user.gstinDoc = req.body.gstinDoc;
      if (req.body.panDoc !== undefined) user.panDoc = req.body.panDoc;
      if (req.body.drugLicense1Doc !== undefined) user.drugLicense1Doc = req.body.drugLicense1Doc;
      if (req.body.drugLicense2Doc !== undefined) user.drugLicense2Doc = req.body.drugLicense2Doc;

      if (req.body.phone !== undefined) {
        const cleanP = req.body.phone ? req.body.phone.toString().replace(/\D/g, '').replace(/^91/, '').slice(-10) : '';
        if (cleanP && cleanP.length !== 10) {
          return res.status(400).json({ message: 'Phone number must contain exactly 10 numeric digits' });
        }
        user.phone = cleanP;
      }

      if (req.body.avatar !== undefined) {
        user.avatar = req.body.avatar;
      }

      const changedFields = [];
      if (req.body.name !== undefined) changedFields.push('name');
      if (req.body.companyName !== undefined) changedFields.push('companyName');
      if (req.body.gstin !== undefined) changedFields.push('gstin');
      if (req.body.pan !== undefined) changedFields.push('pan');
      if (req.body.drugLicense !== undefined || req.body.drugLicense1 !== undefined || req.body.drugLicense2 !== undefined) changedFields.push('drugLicense');
      if (req.body.gstinDoc !== undefined || req.body.panDoc !== undefined || req.body.drugLicense1Doc !== undefined || req.body.drugLicense2Doc !== undefined) changedFields.push('kycDocs');
      if (req.body.phone !== undefined) changedFields.push('phone');
      if (req.body.avatar !== undefined) changedFields.push('avatar');

      const didChangePassword = Boolean(req.body.password);
      if (didChangePassword) {
        const isAdminAccount = user.role === 'admin' || user.role === 'superadmin';
        const pwdValidation = validatePassword(req.body.password, isAdminAccount);
        if (!pwdValidation.valid) {
          return res.status(400).json({ message: pwdValidation.message });
        }
        user.password = req.body.password;
        // NOTE: Kept intentionally because Admin.jsx & AdminChemistApprovals.jsx read plainPassword
        user.plainPassword = req.body.password;
      }

      const updatedUser = await user.save();

      if (didChangePassword) {
        logAuditEvent({
          req,
          user: updatedUser,
          action: 'PASSWORD_CHANGE',
          category: 'AUTH',
          targetId: String(updatedUser._id),
          targetName: updatedUser.companyName || updatedUser.name,
          details: `Password changed by ${updatedUser.email}`,
        });
      }
      if (changedFields.length > 0) {
        logAuditEvent({
          req,
          user: updatedUser,
          action: 'PROFILE_UPDATE',
          category: 'AUTH',
          targetId: String(updatedUser._id),
          targetName: updatedUser.companyName || updatedUser.name,
          details: `Updated profile fields: ${changedFields.join(', ')} (${updatedUser.email})`,
        });
      }

      return res.json({
        _id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        companyName: updatedUser.companyName,
        gstin: updatedUser.gstin,
        pan: updatedUser.pan || '',
        drugLicense: updatedUser.drugLicense,
        drugLicense1: updatedUser.drugLicense1 || updatedUser.drugLicense,
        drugLicense2: updatedUser.drugLicense2 || '',
        gstinDoc: updatedUser.gstinDoc || '',
        panDoc: updatedUser.panDoc || '',
        drugLicense1Doc: updatedUser.drugLicense1Doc || '',
        drugLicense2Doc: updatedUser.drugLicense2Doc || '',
        phone: updatedUser.phone,
        role: updatedUser.role,
        avatar: updatedUser.avatar || '',
        permissions: updatedUser.permissions || {},
        isActive: updatedUser.isActive !== false,
        token: generateToken(updatedUser._id),
      });
    } else {
      return res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    console.error('Profile update error:', error);
    return res.status(500).json({ message: 'Server error updating profile' });
  }
});

// ==========================================
// SUPERADMIN: ADMIN & STAFF MANAGEMENT ROUTES
// ==========================================

// @desc    Get all admin and superadmin staff accounts
// @route   GET /api/users/admins
// @access  Private / SuperAdmin Only
router.get('/admins', protect, superAdminOnly, async (req, res) => {
  try {
    const admins = await User.find({ role: { $in: ['admin', 'superadmin'] } })
      .select('-resetPasswordOtp -resetPasswordExpires')
      .sort({ role: -1, createdAt: -1 });

    return res.json({
      success: true,
      count: admins.length,
      admins: admins.map(a => ({
        _id: a._id,
        name: a.name,
        email: a.email,
        phone: a.phone || '',
        role: a.role,
        avatar: a.avatar || '',
        plainPassword: '••••••••',
        isActive: a.isActive !== false,
        permissions: a.permissions || {},
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      }))
    });
  } catch (err) {
    console.error('Error fetching admins:', err);
    return res.status(500).json({ message: 'Failed to retrieve admin list: ' + err.message });
  }
});

// @desc    Create a new sub-admin staff account
// @route   POST /api/users/admins
// @access  Private / SuperAdmin Only
router.post('/admins', protect, superAdminOnly, async (req, res) => {
  try {
    const { name, email, password, phone, permissions, avatar } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Admin Name is required' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Admin Email (Username) is required' });
    }
    const adminPwdCheck = validatePassword(password, true);
    if (!adminPwdCheck.valid) {
      return res.status(400).json({ message: adminPwdCheck.message });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({
      email: normalizedEmail,
      role: { $in: ['admin', 'superadmin'] }
    });
    if (existing) {
      if (existing.role === 'superadmin') {
        return res.status(400).json({ message: `Cannot overwrite Root SuperAdmin account with email "${normalizedEmail}"` });
      }
      if (existing.role === 'admin') {
        return res.status(400).json({ message: `An admin staff account with email "${normalizedEmail}" already exists` });
      }
    }

    const cleanPhone = phone ? phone.toString().replace(/\D/g, '').replace(/^91/, '').slice(-10) : '';
    if (cleanPhone && cleanPhone.length !== 10) {
      return res.status(400).json({ message: 'Phone number must be exactly 10 digits' });
    }

    const defaultPerms = {
      canManageProducts: true,
      canDeleteProducts: false,
      canBulkImport: true,
      canManageOrders: true,
      canManageLedgers: false,
      canManageCompanies: true,
      canManageNews: true,
      canManageEnquiries: true,
      canClearDatabase: false,
      ...(permissions || {})
    };

    const newAdmin = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: password.trim(),
      phone: cleanPhone,
      role: 'admin',
      avatar: avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(name.trim())}&background=2563eb&color=ffffff&bold=true`,
      isActive: true,
      permissions: defaultPerms,
      companyName: 'Niyansh Pharma Wholesale Operations'
    });

    logAuditEvent({
      req,
      action: 'CREATE',
      category: 'ADMIN_USER',
      targetId: String(newAdmin._id),
      targetName: newAdmin.name,
      details: `Created new admin staff account for "${newAdmin.name}" (${newAdmin.email})`
    });

    // Auto-dispatch professional welcome email with credentials from info@niyanshpharma.com
    try {
      const { sendAdminWelcomeEmail } = require('../utils/emailService');
      sendAdminWelcomeEmail({
        to: newAdmin.email,
        name: newAdmin.name,
        password: password.trim(),
        permissions: newAdmin.permissions,
        role: newAdmin.role,
        isUpdate: false
      }).catch(e => console.warn('Non-fatal welcome email dispatch error:', e.message));
    } catch (e) {}

    return res.status(201).json({
      success: true,
      message: `Admin account for ${newAdmin.name} created successfully!`,
      admin: {
        _id: newAdmin._id,
        name: newAdmin.name,
        email: newAdmin.email,
        phone: newAdmin.phone,
        role: newAdmin.role,
        avatar: newAdmin.avatar,
        plainPassword: '••••••••',
        isActive: newAdmin.isActive,
        permissions: newAdmin.permissions,
        createdAt: newAdmin.createdAt
      }
    });
  } catch (err) {
    console.error('Error creating admin:', err);
    return res.status(500).json({ message: 'Failed to create admin: ' + err.message });
  }
});

// @desc    Update sub-admin staff details, password, status, or permissions
// @route   PUT /api/users/admins/:id
// @access  Private / SuperAdmin Only
router.put('/admins/:id', protect, superAdminOnly, async (req, res) => {
  try {
    const admin = await User.findById(req.params.id);
    if (!admin) {
      return res.status(404).json({ message: 'Admin account not found' });
    }

    const isTargetSuper = admin.role === 'superadmin' || admin.email === 'info@niyanshpharma.com';

    if (req.body.name && req.body.name.trim()) {
      admin.name = req.body.name.trim();
    }

    if (req.body.email && req.body.email.trim()) {
      const normalizedEmail = req.body.email.toLowerCase().trim();
      if (normalizedEmail !== admin.email) {
        const emailTaken = await User.findOne({ email: normalizedEmail, _id: { $ne: admin._id } });
        if (emailTaken) {
          return res.status(400).json({ message: 'Email is already used by another user' });
        }
        admin.email = normalizedEmail;
      }
    }

    if (req.body.phone !== undefined) {
      const cleanPhone = req.body.phone ? req.body.phone.toString().replace(/\D/g, '').replace(/^91/, '').slice(-10) : '';
      if (cleanPhone && cleanPhone.length !== 10) {
        return res.status(400).json({ message: 'Phone number must be exactly 10 digits' });
      }
      admin.phone = cleanPhone;
    }

    if (req.body.avatar !== undefined) {
      admin.avatar = req.body.avatar;
    }

    if (req.body.password !== undefined && String(req.body.password).trim() !== '') {
      const nextAdminPwd = String(req.body.password).trim();
      const adminPwdCheck = validatePassword(nextAdminPwd, true);
      if (!adminPwdCheck.valid) {
        return res.status(400).json({ message: adminPwdCheck.message });
      }
      admin.password = nextAdminPwd;
    }

    // Role and active status protection
    if (!isTargetSuper && req.body.isActive !== undefined) {
      admin.isActive = Boolean(req.body.isActive);
    }

    // Permissions update (SuperAdmin cannot restrict themselves)
    if (!isTargetSuper && req.body.permissions) {
      admin.permissions = {
        ...admin.permissions,
        ...req.body.permissions
      };
    }

    await admin.save();

    logAuditEvent({
      req,
      action: 'UPDATE',
      category: 'ADMIN_USER',
      targetId: String(admin._id),
      targetName: admin.name,
      details: `Updated admin staff profile/permissions for "${admin.name}" (${admin.email})`
    });

    // Auto-dispatch updated credentials email if email changed or resend requested
    try {
      if (req.body.resendEmail || (req.body.email && req.body.email.toLowerCase().trim() !== admin.email)) {
        const { sendAdminWelcomeEmail } = require('../utils/emailService');
        sendAdminWelcomeEmail({
          to: admin.email,
          name: admin.name,
          password: req.body.password ? req.body.password.trim() : 'Your configured account password',
          permissions: admin.permissions,
          role: admin.role,
          isUpdate: true
        }).catch(e => console.warn('Non-fatal updated email dispatch error:', e.message));
      }
    } catch (e) {}

    return res.json({
      success: true,
      message: `Admin "${admin.name}" updated successfully`,
      admin: {
        _id: admin._id,
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        role: admin.role,
        avatar: admin.avatar,
        plainPassword: '••••••••',
        isActive: admin.isActive !== false,
        permissions: admin.permissions || {},
        updatedAt: admin.updatedAt
      }
    });
  } catch (err) {
    console.error('Error updating admin:', err);
    return res.status(500).json({ message: 'Failed to update admin: ' + err.message });
  }
});

// @desc    Resend welcome / credentials email to an admin staff member
// @route   POST /api/users/admins/:id/resend-credentials
// @access  Private / SuperAdmin Only
router.post('/admins/:id/resend-credentials', protect, superAdminOnly, async (req, res) => {
  try {
    const admin = await User.findById(req.params.id);
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }

    // Generate cryptographically secure password for admin (base64url, ~16 chars)
    const pwdToSend = crypto.randomBytes(12).toString('base64url');
    admin.password = pwdToSend;
    await admin.save();

    const { sendAdminWelcomeEmail } = require('../utils/emailService');
    const mailResult = await sendAdminWelcomeEmail({
      to: admin.email,
      name: admin.name,
      password: pwdToSend,
      permissions: admin.permissions,
      role: admin.role,
      isUpdate: true
    });

    logAuditEvent({
      req,
      action: 'RESEND_CREDENTIALS',
      category: 'ADMIN_USER',
      targetId: String(admin._id),
      targetName: admin.name,
      details: `Dispatched login credentials email to "${admin.name}" (${admin.email})`
    });

    return res.json({
      success: true,
      message: mailResult.success
        ? `Credentials email successfully dispatched to ${admin.email}!`
        : mailResult.pendingConfig
        ? `Credentials ready for ${admin.email}. SMTP Password configuration is pending on server.`
        : `Dispatched attempt to ${admin.email} (${mailResult.error || 'Check mailbox'})`,
      mailResult,
      credentials: {
        name: admin.name,
        email: admin.email,
        password: pwdToSend,
        portalUrl: 'https://niyanshpharma.com/admin'
      }
    });
  } catch (err) {
    console.error('Error resending credentials:', err);
    return res.status(500).json({ success: false, message: 'Failed to send credentials: ' + err.message });
  }
});

// @desc    Delete sub-admin staff account
// @route   DELETE /api/users/admins/:id
// @access  Private / SuperAdmin Only
router.delete('/admins/:id', protect, superAdminOnly, async (req, res) => {
  try {
    const admin = await User.findById(req.params.id);
    if (!admin) {
      return res.status(404).json({ message: 'Admin account not found' });
    }

    if (admin.role === 'superadmin' || admin.email === 'info@niyanshpharma.com') {
      return res.status(403).json({ message: 'Root SuperAdmin account cannot be deleted' });
    }

    if (req.user._id.toString() === admin._id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own logged-in account' });
    }

    await User.findByIdAndDelete(admin._id);

    logAuditEvent({
      req,
      action: 'DELETE',
      category: 'ADMIN_USER',
      targetId: String(admin._id),
      targetName: admin.name,
      details: `Deleted admin staff account for "${admin.name}" (${admin.email})`
    });

    return res.json({
      success: true,
      message: `Admin "${admin.name}" (${admin.email}) removed successfully`
    });
  } catch (err) {
    console.error('Error deleting admin:', err);
    return res.status(500).json({ message: 'Failed to delete admin: ' + err.message });
  }
});

// @desc    Inspect account details across database by email or phone
// @route   GET /api/users/inspect/:identifier
// @access  SuperAdmin Only or Sync API Key
router.get('/inspect/:identifier', async (req, res) => {
  try {
    let isAuthorized = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, getJwtSecret());
        const user = await User.findById(decoded.id);
        if (user && (user.role === 'superadmin' || user.role === 'admin')) isAuthorized = true;
      } catch (e) {}
    }
    const apiKey = req.headers['x-sync-api-key'] || req.query.apiKey;
    const syncCheck = validateSyncApiKey(apiKey);
    if (syncCheck.valid) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      return res.status(403).json({ success: false, message: 'SuperAdmin authorization or Sync API Key required' });
    }

    const identifier = decodeURIComponent(req.params.identifier).toLowerCase().trim();
    const cleanPhone = identifier.replace(/\D/g, '');

    const users = await User.find({
      $or: [
        { email: identifier },
        ...(cleanPhone && cleanPhone.length === 10 ? [{ phone: cleanPhone }] : []),
        ...(isValidObjectId(identifier) ? [{ _id: identifier }] : [])
      ]
    }).select('-password -resetPasswordOtp').lean();

    return res.json({
      success: true,
      found: users.length,
      users
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
});

const selfDeleteAttempts = new Map();

// @desc    Register a push token for the logged-in user (Android FCM or iOS APNs; max 5 unique tokens)
// @route   POST /api/users/push-token
// @access  Private
router.post('/push-token', protect, async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token || token.length < 20 || token.length > 4096) {
      return res.status(400).json({ success: false, message: 'Valid push token is required.' });
    }
    const rawPlat = String(req.body?.platform || req.headers['x-client-platform'] || '')
      .trim()
      .toLowerCase();
    const isApnsHex = isRawApnsHexToken(token);
    const platform =
      rawPlat === 'ios' || rawPlat === 'ios_app' || (!rawPlat && isApnsHex) ? 'ios' : 'android';
    const tokenType = platform === 'ios' && isApnsHex ? 'apns' : 'fcm';

    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const existingEntries = normalizeTokenEntries(userDoc.pushTokens);
    const nextEntry = {
      token,
      platform,
      tokenType,
      updatedAt: new Date().toISOString(),
    };
    const nextEntries = [...existingEntries.filter((e) => e.token !== token), nextEntry].slice(-5);
    const patch = { pushTokens: nextEntries };

    // Keep legacy fcmTokens strictly FCM-only so Android push delivery stays 100% clean
    if (tokenType === 'fcm') {
      const existingFcm = normalizeTokens(userDoc.fcmTokens);
      patch.fcmTokens = [...existingFcm.filter((t) => t !== token), token].slice(-5);
    }

    await User.findByIdAndUpdate(req.user._id, patch);
    return res.json({
      success: true,
      count: nextEntries.length,
      platform,
      tokenType,
    });
  } catch (err) {
    console.error('[Push Token] Register error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to save push token.' });
  }
});

// @desc    Remove a push token on logout (both fcmTokens and pushTokens)
// @route   DELETE /api/users/push-token
// @access  Private
router.delete('/push-token', protect, async (req, res) => {
  try {
    const token = String(req.body?.token || req.query?.token || '').trim();
    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const existingFcm = normalizeTokens(userDoc.fcmTokens);
    const existingEntries = normalizeTokenEntries(userDoc.pushTokens);
    if (!token) {
      return res.json({ success: true, count: Math.max(existingFcm.length, existingEntries.length) });
    }
    const remainingFcm = existingFcm.filter((t) => t !== token);
    const remainingEntries = existingEntries.filter((e) => e.token !== token);
    const patch = {};
    if (remainingFcm.length !== existingFcm.length) patch.fcmTokens = remainingFcm;
    if (remainingEntries.length !== existingEntries.length) patch.pushTokens = remainingEntries;
    if (Object.keys(patch).length > 0) {
      await User.findByIdAndUpdate(req.user._id, patch);
    }
    return res.json({ success: true, count: Math.max(remainingFcm.length, remainingEntries.length) });
  } catch (err) {
    console.error('[Push Token] Remove error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to remove push token.' });
  }
});

// @desc    Admin diagnostic check for Firebase status, fcmTokens schema, and matched users' token counts
// @route   GET /api/users/push-diagnostics?mobile=<10-digit>
// @access  Private / Admin
router.get('/push-diagnostics', protect, adminOnly, async (req, res) => {
  try {
    const firebase = getPushStatus();
    let hasFcmTokensColumn = false;
    try {
      const pool = getPool();
      const [cols] = await pool.query("SHOW COLUMNS FROM `users` LIKE 'fcmTokens'");
      hasFcmTokensColumn = Boolean(cols && cols.length > 0);
    } catch {
      hasFcmTokensColumn = false;
    }

    const mobileParam = String(req.query?.mobile || '').trim();
    const matched = mobileParam ? await resolveTargetUsers(mobileParam) : [];
    const matchedUsers = matched.map((u) => {
      const fcmTokens = normalizeTokens(u.fcmTokens);
      const entries = normalizeTokenEntries(u.pushTokens);
      const apnsCount = entries.filter((e) => e.tokenType === 'apns').length;
      return {
        id: String(u._id),
        name: u.companyName || u.name || '',
        mobile: u.phone || '',
        role: u.role || 'user',
        tokenCount: fcmTokens.length,
        apnsTokenCount: apnsCount,
        pushTokenCount: entries.length,
      };
    });

    return res.json({
      firebase,
      hasFcmTokensColumn,
      matchedUsers,
    });
  } catch (err) {
    console.error('[Push Diagnostics] Error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to run push diagnostics.' });
  }
});

// @desc    Delete currently authenticated chemist/user account
// @route   DELETE /api/users/me
// @access  Private (Authenticated User)
router.delete('/me', protect, async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    const rateKey = String(userId || req.ip || 'anon');
    const now = Date.now();
    const entry = selfDeleteAttempts.get(rateKey);
    if (entry && now - entry.windowStart < 15 * 60 * 1000) {
      if (entry.count >= 5) {
        return res.status(429).json({
          success: false,
          message: 'Too many deletion attempts. Please try again after 15 minutes.',
        });
      }
      entry.count += 1;
    } else {
      selfDeleteAttempts.set(rateKey, { count: 1, windowStart: now });
    }

    const confirmText = String(req.body?.confirmText || '').trim();
    if (confirmText !== 'DELETE') {
      return res.status(400).json({
        success: false,
        message: 'Confirmation required: type DELETE to permanently delete your account.',
      });
    }

    const currentUser = userId ? await User.findById(userId) : null;
    if (!currentUser) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }
    if (currentUser.role === 'superadmin' || currentUser.email === 'info@niyanshpharma.com') {
      return res.status(403).json({ success: false, message: 'Root SuperAdmin account cannot be self-deleted' });
    }

    await User.findByIdAndDelete(currentUser._id);

    logAuditEvent({
      req,
      action: 'DELETE',
      category: 'USER_SELF_DELETE',
      targetName: currentUser.email || String(currentUser._id),
      details: `User "${currentUser.companyName || currentUser.name}" (${currentUser.email}) deleted their own account.`
    });

    return res.json({
      success: true,
      message: 'Your account and profile data have been permanently deleted.'
    });
  } catch (err) {
    console.error('Error deleting self account:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
});

// @desc    Permanently delete any account (chemist, user, staff) by email or ID
// @route   DELETE /api/users/account/:identifier
// @access  SuperAdmin Only or Sync API Key
router.delete('/account/:identifier', async (req, res) => {
  try {
    let isAuthorized = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, getJwtSecret());
        const user = await User.findById(decoded.id);
        if (user && user.role === 'superadmin') isAuthorized = true;
      } catch (e) {}
    }
    const apiKey = req.headers['x-sync-api-key'] || req.query.apiKey;
    const syncCheck = validateSyncApiKey(apiKey);
    if (syncCheck.valid) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      return res.status(403).json({ success: false, message: 'SuperAdmin authorization or Sync API Key required' });
    }

    const identifier = decodeURIComponent(req.params.identifier).toLowerCase().trim();
    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Identifier (email or id) is required' });
    }

    if (identifier === 'info@niyanshpharma.com') {
      return res.status(403).json({ success: false, message: 'Root SuperAdmin account cannot be deleted' });
    }

    const cleanPhone = identifier.replace(/\D/g, '');
    const filter = {
      $or: [
        { email: identifier },
        ...(cleanPhone && cleanPhone.length === 10 ? [{ phone: cleanPhone }] : []),
        ...(isValidObjectId(identifier) ? [{ _id: identifier }] : [])
      ],
      role: { $ne: 'superadmin' }
    };

    const deleted = await User.deleteMany(filter);

    logAuditEvent({
      req,
      action: 'DELETE',
      category: 'ADMIN_USER',
      targetName: identifier,
      details: `Purged ${deleted.deletedCount} account(s) matching identifier "${identifier}"`
    });

    return res.json({
      success: true,
      message: `Successfully deleted ${deleted.deletedCount} account(s) matching "${identifier}"`,
      deletedCount: deleted.deletedCount
    });
  } catch (err) {
    console.error('Error deleting account:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
});

// =========================================================================
// SUPERADMIN: CHEMIST REGISTRATION & KYC APPROVAL ENDPOINTS
// =========================================================================

// @desc    Get all registered retail chemists with verification documents
// @route   GET /api/users/chemists
// @access  SuperAdmin & Admin
router.get('/chemists', protect, adminOnly, async (req, res) => {
  try {
    const chemists = await User.find({ role: { $nin: ['admin', 'superadmin'] } })
      .sort({ createdAt: -1 })
      .select('-password -resetPasswordOtp')
      .lean();

    return res.json({
      success: true,
      count: chemists.length,
      chemists
    });
  } catch (err) {
    console.error('Error fetching chemists list:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch chemists: ' + err.message });
  }
});

// @desc    Approve Chemist account and dispatch activation email with login credentials
// @route   POST /api/users/chemists/:id/approve
// @access  SuperAdmin & Admin
router.post('/chemists/:id/approve', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const chemist = await User.findById(id);

    if (!chemist) {
      return res.status(404).json({ success: false, message: 'Chemist not found' });
    }
    if (chemist.role === 'admin' || chemist.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'Cannot approve/modify admin account via chemist endpoint' });
    }

    chemist.isApproved = true;
    chemist.status = 'approved';
    chemist.isActive = true;
    chemist.rejectionReason = '';

    if (req.body.hidePtr !== undefined) {
      chemist.hidePtr = Boolean(req.body.hidePtr);
    }
    if (req.body.hiddenPtrCompanies !== undefined) {
      chemist.hiddenPtrCompanies = normalizeHiddenPtrCompanies(req.body.hiddenPtrCompanies);
    }

    const explicitPassword = (req.body.plainPassword || req.body.password || '').toString().trim();
    if (explicitPassword) {
      chemist.password = explicitPassword;
    }
    await chemist.save();

    // Send Activation Email without overwriting the user's chosen registration password
    let mailResult = { success: false, error: 'Email dispatch not attempted' };
    try {
      mailResult = await Promise.race([
        sendChemistApprovalEmail({
          to: chemist.email,
          name: chemist.name,
          companyName: chemist.companyName,
          email: chemist.email,
          plainPassword: explicitPassword,
          drugLicense: chemist.drugLicense1 || chemist.drugLicense || ''
        }),
        new Promise((resolve) => setTimeout(() => resolve({ success: false, error: 'Email dispatch timed out' }), 8000))
      ]);
    } catch (mailErr) {
      console.warn('[Chemist Approval] Email notification notice:', mailErr.message);
      mailResult = { success: false, error: mailErr.message };
    }

    logAuditEvent({
      req,
      user: req.user,
      action: 'CHEMIST_APPROVED',
      category: 'AUTH',
      targetId: String(chemist._id),
      targetName: chemist.companyName,
      details: `Approved chemist ${chemist.companyName} (${chemist.email}). Login activated. Email sent: ${Boolean(mailResult?.success)}`
    });

    // Non-blocking FCM push notification
    void sendPushToUser(chemist, {
      title: 'KYC Approved! Welcome to Niyansh Pharma',
      body: `Your account for ${chemist.companyName || chemist.name} is active. Tap to access wholesale PTR rates.`,
      channelId: 'kyc',
      data: { screen: 'profile' },
    }).catch((pushErr) => console.warn('[Push KYC Approve]', pushErr.message));

    return res.json({
      success: true,
      emailSent: Boolean(mailResult?.success),
      emailMethod: mailResult?.method || null,
      emailError: mailResult?.success ? null : (mailResult?.error || 'Email gateway blocked or unconfigured'),
      message: mailResult?.success
        ? `Chemist "${chemist.companyName}" approved & activation email sent to ${chemist.email}!`
        : `Chemist "${chemist.companyName}" approved in database, but email failed (${mailResult?.error || 'transport unavailable'}).`,
      chemist
    });
  } catch (err) {
    console.error('Error approving chemist:', err);
    return res.status(500).json({ success: false, message: 'Failed to approve chemist: ' + err.message });
  }
});

// @desc    Update Chemist PTR Visibility & Company-wise PTR Restrictions
// @route   PATCH /api/users/chemists/:id/ptr-settings
// @access  SuperAdmin & Admin
router.patch('/chemists/:id/ptr-settings', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const chemist = await User.findById(id);

    if (!chemist) {
      return res.status(404).json({ success: false, message: 'Chemist not found' });
    }
    if (chemist.role === 'admin' || chemist.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'Cannot modify admin account via chemist endpoint' });
    }

    if (req.body.hidePtr !== undefined) {
      chemist.hidePtr = Boolean(req.body.hidePtr);
    }
    if (req.body.hiddenPtrCompanies !== undefined) {
      chemist.hiddenPtrCompanies = normalizeHiddenPtrCompanies(req.body.hiddenPtrCompanies);
    }

    await chemist.save();

    logAuditEvent({
      req,
      user: req.user,
      action: 'CHEMIST_PTR_SETTINGS_UPDATED',
      category: 'AUTH',
      targetId: String(chemist._id),
      targetName: chemist.companyName || chemist.name,
      details: `Updated PTR visibility for ${chemist.companyName || chemist.email}: hidePtr=${Boolean(chemist.hidePtr)}, hiddenPtrCompanies=${JSON.stringify(normalizeHiddenPtrCompanies(chemist.hiddenPtrCompanies))}`
    });

    const sanitizedChemist = { ...chemist };
    delete sanitizedChemist.password;
    delete sanitizedChemist.resetPasswordOtp;

    return res.json({
      success: true,
      message: `PTR access settings updated for "${chemist.companyName || chemist.name}".`,
      chemist: {
        ...sanitizedChemist,
        hidePtr: isHidePtrEnabled(chemist),
        hiddenPtrCompanies: normalizeHiddenPtrCompanies(chemist.hiddenPtrCompanies),
      }
    });
  } catch (err) {
    console.error('Error updating chemist PTR settings:', err);
    return res.status(500).json({ success: false, message: 'Failed to update PTR settings: ' + err.message });
  }
});

// @desc    Reject Chemist KYC application and send notification
// @route   POST /api/users/chemists/:id/reject
// @access  SuperAdmin & Admin
router.post('/chemists/:id/reject', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const chemist = await User.findById(id);
    if (!chemist) {
      return res.status(404).json({ success: false, message: 'Chemist not found' });
    }
    if (chemist.role === 'admin' || chemist.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'Cannot reject admin account via chemist endpoint' });
    }

    chemist.isApproved = false;
    chemist.status = 'rejected';
    chemist.isActive = false;
    chemist.rejectionReason = reason?.trim() || 'KYC Documents or Drug License Verification Failed';
    await chemist.save();

    let mailResult = { success: false, error: 'Email dispatch not attempted' };
    try {
      mailResult = await sendChemistRejectionEmail({
        to: chemist.email,
        name: chemist.name,
        companyName: chemist.companyName,
        reason: chemist.rejectionReason
      });
    } catch (e) {
      console.warn('[Chemist Rejection] Email notification notice:', e.message);
      mailResult = { success: false, error: e.message };
    }

    logAuditEvent({
      req,
      user: req.user,
      action: 'CHEMIST_REJECTED',
      category: 'AUTH',
      targetId: String(chemist._id),
      targetName: chemist.companyName,
      details: `Rejected chemist ${chemist.companyName} (${chemist.email}). Reason: ${chemist.rejectionReason}. Email sent: ${Boolean(mailResult?.success)}`
    });

    // Non-blocking FCM push notification
    void sendPushToUser(chemist, {
      title: 'KYC Verification Update',
      body: chemist.rejectionReason
        ? `Application not approved: ${chemist.rejectionReason}`
        : 'Your KYC application needs attention. Tap to view details.',
      channelId: 'kyc',
      data: { screen: 'profile' },
    }).catch((pushErr) => console.warn('[Push KYC Reject]', pushErr.message));

    return res.json({
      success: true,
      emailSent: Boolean(mailResult?.success),
      emailMethod: mailResult?.method || null,
      emailError: mailResult?.success ? null : (mailResult?.error || 'Email gateway blocked or unconfigured'),
      message: mailResult?.success
        ? `Chemist application rejected and notification email sent to ${chemist.email}.`
        : `Chemist application marked as rejected in database, but rejection email failed (${mailResult?.error || 'transport unavailable'}).`,
      chemist
    });
  } catch (err) {
    console.error('Error rejecting chemist:', err);
    return res.status(500).json({ success: false, message: 'Failed to reject chemist: ' + err.message });
  }
});

// @desc    Resend Chemist Login Credentials Email
// @route   POST /api/users/chemists/:id/resend-credentials
// @access  SuperAdmin & Admin
router.post('/chemists/:id/resend-credentials', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    let chemist = null;

    if (id && id.length === 24) {
      chemist = await User.findById(id);
    }
    if (!chemist && req.body.email) {
      chemist = await User.findOne({ email: req.body.email.toLowerCase().trim() });
    }

    const recipient = (chemist?.email || req.body.email || req.body.to || '').toLowerCase().trim();
    if (!recipient) {
      return res.status(400).json({ success: false, message: 'Valid recipient email required' });
    }

    const explicitPassword = (req.body.plainPassword || req.body.password || '').toString().trim();

    if (chemist && explicitPassword) {
      chemist.password = explicitPassword;
      await chemist.save();
    }

    const mailResult = await sendChemistApprovalEmail({
      to: recipient,
      name: chemist?.name || req.body.name || 'Valued Pharmacy Partner',
      companyName: chemist?.companyName || req.body.companyName || 'Retail Pharmacy',
      email: recipient,
      plainPassword: explicitPassword,
      drugLicense: chemist?.drugLicense1 || chemist?.drugLicense || req.body.drugLicense || 'Submitted & Verified'
    });

    if (!mailResult?.success) {
      return res.status(502).json({
        success: false,
        emailSent: false,
        message: mailResult?.error || 'Email delivery failed on live server. Configure HTTPS Email Gateway (Brevo/Resend/Relay).'
      });
    }

    return res.json({
      success: true,
      emailSent: true,
      emailMethod: mailResult?.method || null,
      message: `Credentials email sent to ${recipient} via ${mailResult?.method || 'Email Gateway'}`,
      messageId: mailResult?.messageId
    });
  } catch (err) {
    console.error('Error resending chemist credentials:', err);
    return res.status(500).json({ success: false, message: 'Failed to resend credentials: ' + err.message });
  }
});

// @desc    Direct Email Dispatch for Chemist Approval & Credentials
// @route   POST /api/users/send-approval-email
// @access  Private / Admin
router.post('/send-approval-email', protect, adminOnly, async (req, res) => {
  try {
    const { to, email, name, companyName, plainPassword, password, drugLicense, phone } = req.body;
    const recipient = (to || email || '').trim().toLowerCase();

    if (!recipient) {
      return res.status(400).json({ success: false, message: 'Recipient email is required' });
    }

    const pwdToSend = (plainPassword || password || '').toString().trim();

    const mailResult = await sendChemistApprovalEmail({
      to: recipient,
      name: name || 'Valued Pharmacy Partner',
      companyName: companyName || 'Retail Pharmacy',
      email: recipient,
      plainPassword: pwdToSend,
      drugLicense: drugLicense || 'Submitted & Verified'
    });

    if (!mailResult?.success) {
      return res.status(502).json({
        success: false,
        emailSent: false,
        message: mailResult?.error || 'Email delivery failed on live server.'
      });
    }

    return res.json({
      success: true,
      emailSent: true,
      emailMethod: mailResult?.method || null,
      message: `Approval & credentials email dispatched to ${recipient}`,
      messageId: mailResult?.messageId,
      credentials: {
        username: recipient,
        password: pwdToSend
      }
    });
  } catch (err) {
    console.error('Direct approval email error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// @desc    Validate current user session; detects deleted or deactivated accounts instantly
// @route   GET /api/users/validate-session
// @access  Private (Retailer & Admin)
router.get('/validate-session', protect, async (req, res) => {
  if (req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')) {
    req.user.isActive = true;
  }
  res.json({
    success: true,
    user: {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      isActive: req.user.isActive !== false,
      isApproved: req.user.isApproved,
      status: req.user.status
    }
  });
});

// @desc    Delete Chemist registration entry permanently from MySQL database
// @route   DELETE /api/users/chemists/:id
// @access  SuperAdmin & Admin
router.delete('/chemists/:id', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const chemist = await User.findById(id);

    if (!chemist) {
      return res.status(404).json({
        success: false,
        message: 'Chemist record not found in database'
      });
    }

    if (chemist.role === 'admin' || chemist.role === 'superadmin') {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete admin accounts via chemist endpoint'
      });
    }

    const email = chemist.email;
    const companyName = chemist.companyName || chemist.name;
    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(500).json({
        success: false,
        message: 'Failed to delete chemist record from database'
      });
    }

    // Double-check DB deletion
    const remaining = await User.findById(id);
    if (remaining) {
      await User.deleteOne({ _id: String(id) });
    }

    logAuditEvent({
      req,
      user: req.user,
      action: 'CHEMIST_DELETED',
      category: 'AUTH',
      targetId: String(id),
      targetName: companyName,
      details: `Permanently deleted chemist "${companyName}" (${email}) from database.`
    });

    return res.json({
      success: true,
      message: `Chemist "${companyName}" permanently deleted from database.`,
      deletedId: id,
      deletedEmail: email
    });
  } catch (err) {
    console.error('Error deleting chemist:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete chemist: ' + err.message });
  }
});

module.exports = router;
