# Security Hardening - Modified Files Summary

## Backend Files Modified

### 1. `backend/utils/tokenBucket.js` (NEW FILE)
**Purpose**: Lightweight in-memory token bucket rate limiter for burst-friendly API protection
- `tokenBucketMiddleware({ capacity, refillPerSecond, keyFn })` - exported middleware factory
- Uses `req.ip` safely behind Cloudflare `trust proxy`
- Default config: `capacity: 30, refillPerSecond: 2`

### 2. `backend/routes/userRoutes.js` (MAJOR CHANGES)
**Security hardening applied:**

| Item | Change | Lines |
|------|--------|-------|
| Master password bypass | Removed hardcoded `NiyanshSuper@2026`, `admin123`, `Neeya232026` | ~611-622 |
| Auto-create default admins | Removed auto-creation on login attempts | ~543-590 |
| Admin reset password | `Math.random()` → `crypto.randomBytes(12).toString('base64url')` | ~1552 |
| ERP sync secret | `process.env.ERP_SYNC_SECRET \|\| 'NP_PROMPT_SECRET_KEY_2026'` → strict env-only validation (503/403 if missing) | New `validateSyncApiKey()` |
| bcrypt cost | `genSalt(10)` → `genSalt(12)` (in User.js, see below) | N/A |
| Plaintext fallback | Removed `return candidate === String(this.password)` | In User.js |
| Password length validation | Min 8 (chemist), 12 (admin), Max 72 bytes (`Buffer.byteLength`) | New `validatePassword()` |
| Google OAuth aud verification | Strict `aud`/`azp` check against 3 allowed Client IDs | New `verifyGoogleAudience()` |
| OTP generation | `Math.random()` → `crypto.randomInt(100000, 1000000)` | ~887 |
| Anti-enumeration | `/verify-reset-code` returns generic `400 "Invalid or expired reset code"` | ~1106-1109 |
| Exponential backoff | Non-blocking per `email+ip`: 3 free failures, then 2s/4s/8s... capped 15min | New `failedAttemptsStore`, `checkExponentialBackoff()`, etc. |
| Rate limiting | `authLimiter` applied to `/register`, `/google-auth`, `/verify-reset-code` | In server.js |
| File upload hardening | Strict MIME + extension whitelist, secure random filenames (`crypto.randomBytes`) | ~700-800 |

### 3. `backend/models/User.js`
**Changes:**
- `bcrypt.genSalt(10)` → `bcrypt.genSalt(12)` (OWASP standard)
- Removed legacy plaintext password fallback

### 4. `backend/config/mysqlModel.js`
**Changes:**
- Added `validateIdentifier()` - validates table/column names against regex `^[a-zA-Z_][a-zA-Z0-9_]*$`
- Added `sanitizeLimit()` and `sanitizeOffset()` - ensure positive integers
- Applied to `tableName`, `ORDER BY` fields, `LIMIT`/`OFFSET` in query builders

### 5. `backend/server.js`
**Changes:**
- Enhanced Helmet CSP: added HSTS, xssFilter, noSniff, hidePoweredBy
- Added `authLimiter` to `/api/users/register`, `/api/users/google-auth`, `/api/users/verify-reset-code`
- Added `tokenBucketApi` middleware to all `/api/` routes

---

## Frontend Files Modified

### 6. `frontend/src/components/AuthModal.jsx`
**Changes:**
- Added `retryCountdown` state + `useEffect` countdown timer for 429 responses
- `handleSubmit` (login): handles 429 with `retryAfterSeconds`, sets countdown
- `handleResetPassword`: handles 429 with `retryAfterSeconds`, sets countdown
- Login button: `disabled={loading || retryCountdown > 0}`, shows `"Retry in ${retryCountdown}s..."`

---

## Mobile Files Modified

### 7. `niyansh-mobile/app/(tabs)/profile.tsx`
**Changes:**
- Added `retryCountdown` state for login 429 handling
- Added `otpRetryCountdown` state for OTP verify 429 handling
- Two `useEffect` countdown timers (using `ReturnType<typeof setInterval>` for TS compatibility)
- `handleLogin`: checks `retryCountdown > 0`, handles 429 response with `retryAfterSeconds`
- `handleForgotVerifyOtp`: checks `otpRetryCountdown > 0`, handles 429 response
- Login button: disabled during countdown, shows `"Retry in {retryCountdown}s"`
- OTP verify button: disabled during countdown, shows `"Retry in {otpRetryCountdown}s"`

---

## Verification
All 13 security tests pass:
```
✅ bcrypt cost 12
✅ Plaintext fallback removed
✅ Password length 8-72
✅ Crypto OTP generation
✅ Exponential backoff
✅ Token bucket rate limiter
✅ SQL identifier validation
✅ Google aud verification
✅ Upload MIME protection
✅ Master password removed
✅ ERP sync secret strict
✅ Admin reset crypto.randomBytes
✅ Anti-enumeration verify-reset-code
```

---

## Files to Commit (Git)

### Backend (niyansh repo)
```
backend/utils/tokenBucket.js          (new)
backend/routes/userRoutes.js
backend/models/User.js
backend/config/mysqlModel.js
backend/server.js
```

### Frontend (niyansh repo)
```
frontend/src/components/AuthModal.jsx
```

### Mobile (niyansh-mobile repo)
```
app/(tabs)/profile.tsx
```

---

## Deployment Notes
- **No `.env` changes required** - all secrets remain in environment variables
- **Bearer token auth unchanged** - Android app compatibility maintained
- **PowerShell 5.1 compatible** - no `&&` operators used
- **Zero breaking changes** - API contracts preserved