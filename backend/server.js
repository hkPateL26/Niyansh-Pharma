const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const initDefaults = require('./config/initDefaults');
const { sendSeoHtml } = require('./utils/seoHtmlInjector');
const { tokenBucketMiddleware } = require('./utils/tokenBucket');

// Load environment variables (supports starting from repo root or backend/)
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config();

// Connect to Database and initialize defaults asynchronously
connectDB()
  .then(() => initDefaults())
  .catch((err) => console.error('Database initialization error:', err.message));

const app = express();

// Trust first proxy (Cloudflare / GoDaddy Passenger / Apache) for accurate client IPs
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers (Helmet)
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://apis.google.com', 'https://challenges.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://res.cloudinary.com',
          'https://*.googleusercontent.com',
          'https://niyanshpharma.com',
          'https://*.tile.openstreetmap.org',
          'https:',
        ],
        connectSrc: [
          "'self'",
          'https://niyanshpharma.com',
          'https://accounts.google.com',
          'https://oauth2.googleapis.com',
          'https://www.googleapis.com',
          'https://res.cloudinary.com',
          'https://challenges.cloudflare.com',
          'https://api.postalpincode.in',
        ],
        frameSrc: ["'self'", 'https://accounts.google.com', 'https://challenges.cloudflare.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'"],
      },
    },
    xFrameOptions: { action: 'sameorigin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    xssFilter: true,
    noSniff: true,
    hidePoweredBy: true,
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
  })
);

// Strict CORS origin whitelist
const allowedOrigins = new Set([
  'https://niyanshpharma.com',
  'https://www.niyanshpharma.com',
  'http://niyanshpharma.com',
  'http://www.niyanshpharma.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5001',
  'http://127.0.0.1:5001',
  ...(process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : []),
]);

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'niyanshpharma.com' || parsed.hostname.endsWith('.niyanshpharma.com')) {
      return true;
    }
    if (
      process.env.NODE_ENV !== 'production' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
};

// Middlewares
app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-sync-api-key',
      'X-Requested-With',
      'x-chat-session-token',
      'x-client-platform',
      'x-app-version',
      'x-device-name',
    ],
  })
);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Uploads Static Folder
const uploadDir = path.join(__dirname, 'uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {
  // Ignore in read-only environments
}
const uploadsStaticOptions = {
  maxAge: '30d',
  setHeaders: (res, filePath) => {
    if (filePath.includes(`${path.sep}banners${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
};
app.use('/uploads', express.static(uploadDir, uploadsStaticOptions));
app.use('/api/uploads', express.static(uploadDir, uploadsStaticOptions));

const { getMaintenanceState } = require('./utils/maintenanceManager');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const { getJwtSecret } = require('./utils/jwtSecret');

// Centralized API router (supports both /api/* and root /* if Passenger strips PassengerBaseURI "/api")
const apiRouter = express.Router();

const crypto = require('crypto');

const shouldSkipRateLimit = () => process.env.NODE_ENV === 'test';

const getClientIpKey = (req) => {
  const cfIp = req.headers['cf-connecting-ip'];
  if (cfIp && typeof cfIp === 'string') return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (xff && typeof xff === 'string') return xff.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

const hasBearerToken = (req) =>
  typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');

const getAuthenticatedRateKey = (req) => {
  const ip = getClientIpKey(req);
  if (hasBearerToken(req)) {
    const token = req.headers.authorization.slice(7).trim();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
    return `${ip}:auth:${tokenHash}`;
  }
  return ip;
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: getClientIpKey,
  // Authenticated sessions use authenticatedLimiter; login endpoints use authLimiter
  skip: (req) => shouldSkipRateLimit() || hasBearerToken(req) || req.path === '/users/login',
  message: { message: 'Too many requests from this IP, please try again shortly.' },
});

const authenticatedLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: getAuthenticatedRateKey,
  skip: (req) => shouldSkipRateLimit() || !hasBearerToken(req),
  message: { message: 'Too many requests from your session, please pause a moment and try again.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: getClientIpKey,
  skip: shouldSkipRateLimit,
  message: { message: 'Too many failed authentication attempts. Please wait 15 minutes and try again.' },
});

const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: getClientIpKey,
  skip: (req) => shouldSkipRateLimit() || req.method === 'GET' || req.method === 'OPTIONS',
  message: { message: 'Too many submissions from this IP. Please try again in a few minutes.' },
});

// Token Bucket middleware for general API burst protection (capacity: 30, refill: 2/sec)
// Skip authenticated GET bursts (already governed by authenticatedLimiter at 3000/15m)
const tokenBucketApi = tokenBucketMiddleware({
  capacity: 30,
  refillPerSecond: 2,
  keyFn: getClientIpKey,
  skip: (req) => shouldSkipRateLimit() || (hasBearerToken(req) && req.method === 'GET'),
});

apiRouter.use(apiLimiter);
apiRouter.use(authenticatedLimiter);
apiRouter.use('/users/login', authLimiter);
apiRouter.use('/users/register', authLimiter);
apiRouter.use('/users/google-auth', authLimiter);
apiRouter.use('/users/apple-auth', authLimiter);
apiRouter.use('/users/forgot-password', authLimiter);
apiRouter.use('/users/reset-password', authLimiter);
apiRouter.use('/users/verify-otp', authLimiter);
apiRouter.use('/users/verify-reset-code', authLimiter);
apiRouter.use('/enquiries', publicFormLimiter);
apiRouter.use('/careers', publicFormLimiter);

// Database readiness & cache-busting middleware for all API routes
let isDefaultsInitialized = false;
let lastDbPingAt = 0;
let inflightDbPing = null;
const DB_PING_TTL_MS = 30 * 1000;

apiRouter.use(async (req, res, next) => {
  // Public GET endpoints use no-cache (revalidates without blocking bfcache);
  // mutating or authenticated/sensitive endpoints use no-store.
  const isSensitiveApi =
    req.method !== 'GET' ||
    hasBearerToken(req) ||
    /^\/(users|orders|ledger|audit)(\/|$)/.test(req.path);

  if (isSensitiveApi) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Surrogate-Control', 'no-store');
  } else {
    res.set('Cache-Control', 'no-cache, must-revalidate');
  }
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  try {
    if (Date.now() - lastDbPingAt > DB_PING_TTL_MS) {
      if (!inflightDbPing) {
        inflightDbPing = connectDB()
          .then(() => {
            lastDbPingAt = Date.now();
          })
          .finally(() => {
            inflightDbPing = null;
          });
      }
      await inflightDbPing;
    }
    if (!isDefaultsInitialized) {
      await initDefaults();
      isDefaultsInitialized = true;
    }
  } catch (err) {
    return res.status(503).json({ message: 'Database unavailable', error: err.message });
  }

  // Dynamic Maintenance Mode gate: block public & chemist APIs, keep Admin & SuperAdmin 100% operational
  try {
    const mState = await getMaintenanceState();
    if (mState.enabled) {
      const isPublicStatus = req.method === 'GET' && req.path === '/settings/maintenance-status';
      const isAdminLogin = req.method === 'POST' && req.path === '/users/login' && req.body?.portal === 'admin';
      if (!isPublicStatus && !isAdminLogin) {
        let isAdminSession = false;
        if (hasBearerToken(req)) {
          try {
            const token = req.headers.authorization.split(' ')[1];
            const decoded = jwt.verify(token, getJwtSecret());
            const u = await User.findById(decoded.id).select('role isActive email');
            if (u && (u.role === 'admin' || u.role === 'superadmin') && (u.isActive !== false || u.email === 'info@niyanshpharma.com')) {
              isAdminSession = true;
            }
          } catch (_) {}
        }
        if (!isAdminSession) {
          res.set('Retry-After', '3600');
          res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          return res.status(503).json({
            success: false,
            maintenance: true,
            message: 'Niyansh Pharma portal is currently under scheduled maintenance. All public & chemist services are temporarily paused.',
          });
        }
      }
    }
  } catch (_) {}

  next();
});

// Apply token bucket for general API burst protection
apiRouter.use(tokenBucketApi);

// API Health / Landing Check
apiRouter.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Niyansh Pharma API is running...' });
});

// API Routes
apiRouter.use('/products', require('./routes/productRoutes'));
apiRouter.use('/companies', require('./routes/companyRoutes'));
apiRouter.use('/orders', require('./routes/orderRoutes'));
apiRouter.use('/ledger', require('./routes/ledgerRoutes'));
apiRouter.get('/news', (req, res) => res.json({ success: true, news: [], data: [] }));
apiRouter.use('/enquiries', require('./routes/enquiryRoutes'));
apiRouter.use('/careers', require('./routes/careerRoutes'));
apiRouter.use('/users', require('./routes/userRoutes'));
apiRouter.use('/ai', require('./routes/aiRoutes'));
apiRouter.use('/settings', require('./routes/settingRoutes'));
apiRouter.use('/sync', require('./routes/syncRoutes'));
apiRouter.use('/audit', require('./routes/auditRoutes'));
apiRouter.use('/analytics', require('./routes/analyticsRoutes'));

app.use('/api', apiRouter);
app.use('/', async (req, res, next) => {
  if (/^\/(sitemap\.xml|robots\.txt)$/i.test(req.path)) {
    try {
      const mState = await getMaintenanceState();
      if (mState.enabled) {
        return res.status(503).send('Service Unavailable - Under Maintenance');
      }
    } catch (_) {}
  }
  return next();
}, require('./routes/seoRoutes'));

// Serve static frontend build if available (dev / monolithic mode)
const frontendDist = path.join(__dirname, '../frontend/dist');
const isPassengerMounted = Boolean(process.env.IN_PASSENGER || process.env.PASSENGER_BASE_URI);

if (fs.existsSync(frontendDist) && !isPassengerMounted) {
  const applyNoCacheHeaders = (res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  };

  // Server-side SEO & social preview meta injection for dynamic product & company routes
  app.get(['/products/:id', '/companies/:id'], async (req, res) => {
    applyNoCacheHeaders(res);
    try {
      const mState = await getMaintenanceState();
      if (mState.enabled) {
        return res.status(503).sendFile(path.join(frontendDist, 'index.html'));
      }
    } catch (_) {}
    return sendSeoHtml(req, res, frontendDist);
  });

  app.use(
    express.static(frontendDist, {
      setHeaders: (res, filePath) => {
        const base = path.basename(filePath);
        if (
          base === 'index.html' ||
          base === 'sw.js' ||
          base === 'manifest.json' ||
          base === 'manifest.webmanifest' ||
          /^workbox-.*\.js$/i.test(base)
        ) {
          applyNoCacheHeaders(res);
          return;
        }
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );

  app.get('*', async (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    applyNoCacheHeaders(res);
    if (req.path.startsWith('/admin')) {
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    try {
      const mState = await getMaintenanceState();
      if (mState.enabled) {
        return res.status(503).sendFile(path.join(frontendDist, 'index.html'));
      }
    } catch (_) {}
    return sendSeoHtml(req, res, frontendDist);
  });
} else {
  // GoDaddy cPanel Passenger / API-only mode: also mount apiRouter at root in case PassengerBaseURI "/api" strips /api
  app.use('/', apiRouter);
}

// Error handling middleware
app.use((err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  res.status(statusCode).json({
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
});

if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on http://0.0.0.0:${PORT}`);
  });
}

module.exports = app;
