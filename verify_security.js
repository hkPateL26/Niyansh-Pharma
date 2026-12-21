#!/usr/bin/env node
/**
 * Security Hardening Verification Script
 * Tests all 9 hardening items
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Helper to read file
function readFile(filepath) {
  return fs.readFileSync(filepath, 'utf8');
}

// Test 1: bcrypt cost 12 in User.js
function testBcryptCost12() {
  const userModel = readFile('backend/models/User.js');
  const hasCost12 = userModel.includes('bcrypt.genSalt(12)') || userModel.includes('bcrypt.genSaltSync(12)');
  const hasCost10 = userModel.includes('bcrypt.genSalt(10)') || userModel.includes('bcrypt.genSaltSync(10)');
  console.log('TEST 1: bcrypt cost 12');
  console.log(`  - genSalt(12) found: ${hasCost12}`);
  console.log(`  - genSalt(10) found (should be false): ${hasCost10}`);
  return hasCost12 && !hasCost10;
}

// Test 2: Plaintext fallback removed
function testPlaintextFallbackRemoved() {
  const userModel = readFile('backend/models/User.js');
  const hasPlaintextFallback = userModel.includes('candidate === String(this.password)') ||
                               userModel.includes('candidate === this.password') ||
                               userModel.includes('return candidate === String');
  console.log('TEST 2: Plaintext fallback removed');
  console.log(`  - Plaintext fallback found (should be false): ${hasPlaintextFallback}`);
  return !hasPlaintextFallback;
}

// Test 3: Password length validation 8-72
function testPasswordLengthValidation() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasMin8 = userRoutes.includes('min 8') || userRoutes.includes('minimum') || 
                  userRoutes.includes('validatePassword') || userRoutes.includes('password.length < 8');
  const hasMax72 = userRoutes.includes('72') && (userRoutes.includes('Buffer.byteLength') || userRoutes.includes('byteLength'));
  console.log('TEST 3: Password length validation (8-72)');
  console.log(`  - Min 8 validation found: ${hasMin8}`);
  console.log(`  - Max 72 (byteLength) validation found: ${hasMax72}`);
  return hasMin8 && hasMax72;
}

// Test 4: crypto.randomInt OTP
function testCryptoOTP() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasCryptoRandomInt = userRoutes.includes('crypto.randomInt(100000, 1000000)');
  const hasMathRandom = userRoutes.includes('Math.random()') && userRoutes.includes('otp');
  console.log('TEST 4: Cryptographic OTP generation');
  console.log(`  - crypto.randomInt(100000, 1000000) found: ${hasCryptoRandomInt}`);
  console.log(`  - Math.random() for OTP found (should be false): ${hasMathRandom}`);
  return hasCryptoRandomInt && !hasMathRandom;
}

// Test 5: Exponential backoff sequence
function testExponentialBackoff() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasBackoffStore = userRoutes.includes('failedAttemptsStore') || userRoutes.includes('failedAttempts');
  const hasBackoffLogic = userRoutes.includes('Math.pow(2, failedAttempts') || userRoutes.includes('2 * Math.pow(2,');
  const hasLockedUntil = userRoutes.includes('lockedUntil');
  const has429Response = userRoutes.includes('429') && userRoutes.includes('retryAfterSeconds');
  console.log('TEST 5: Exponential backoff');
  console.log(`  - Failed attempts tracking: ${hasBackoffStore}`);
  console.log(`  - Exponential delay formula: ${hasBackoffLogic}`);
  console.log(`  - lockedUntil tracking: ${hasLockedUntil}`);
  console.log(`  - 429 with retryAfterSeconds: ${has429Response}`);
  return hasBackoffStore && hasBackoffLogic && hasLockedUntil && has429Response;
}

// Test 6: Token bucket middleware
function testTokenBucket() {
  const tokenBucket = readFile('backend/utils/tokenBucket.js');
  const hasCapacity = tokenBucket.includes('capacity');
  const hasRefill = tokenBucket.includes('refillPerSecond') || tokenBucket.includes('refillRate');
  const hasKeyFn = tokenBucket.includes('keyFn') || tokenBucket.includes('req.ip');
  const serverJs = readFile('backend/server.js');
  const appliedToApi = serverJs.includes('tokenBucketApi') || serverJs.includes('tokenBucketMiddleware');
  console.log('TEST 6: Token bucket rate limiter');
  console.log(`  - capacity config: ${hasCapacity}`);
  console.log(`  - refillPerSecond config: ${hasRefill}`);
  console.log(`  - keyFn (req.ip): ${hasKeyFn}`);
  console.log(`  - Applied to /api/ in server.js: ${appliedToApi}`);
  return hasCapacity && hasRefill && hasKeyFn && appliedToApi;
}

// Test 7: SQL identifier validation
function testSQLIdentifierValidation() {
  const mysqlModel = readFile('backend/config/mysqlModel.js');
  const hasValidateIdentifier = mysqlModel.includes('validateIdentifier');
  const hasSanitizeLimit = mysqlModel.includes('sanitizeLimit');
  const hasSanitizeOffset = mysqlModel.includes('sanitizeOffset');
  const appliedToTable = mysqlModel.includes('validateIdentifier(tableName') || mysqlModel.includes('validateIdentifier(table');
  const appliedToOrderBy = mysqlModel.includes('validateIdentifier') && mysqlModel.includes('ORDER BY');
  console.log('TEST 7: SQL identifier validation');
  console.log(`  - validateIdentifier function: ${hasValidateIdentifier}`);
  console.log(`  - sanitizeLimit function: ${hasSanitizeLimit}`);
  console.log(`  - sanitizeOffset function: ${hasSanitizeOffset}`);
  console.log(`  - Applied to tableName: ${appliedToTable}`);
  console.log(`  - Applied to ORDER BY: ${appliedToOrderBy}`);
  return hasValidateIdentifier && hasSanitizeLimit && hasSanitizeOffset && appliedToTable && appliedToOrderBy;
}

// Test 8: Google aud verification
function testGoogleAudVerification() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasVerifyAud = userRoutes.includes('verifyGoogleAudience') || userRoutes.includes('aud') || userRoutes.includes('azp');
  const hasClientIds = userRoutes.includes('501693234114-63ap97lk8op6p12tioarj0nsqnv7b6ir') &&
                       userRoutes.includes('501693234114-f9v3mq570d4ujeehjj0qda0s57i13tor');
  const hasRejectMismatch = userRoutes.includes('401') && (userRoutes.includes('aud') || userRoutes.includes('audience'));
  console.log('TEST 8: Google OAuth aud verification');
  console.log(`  - Audience verification logic: ${hasVerifyAud}`);
  console.log(`  - Both client IDs configured: ${hasClientIds}`);
  console.log(`  - Reject on mismatch (401): ${hasRejectMismatch}`);
  return hasVerifyAud && hasClientIds && hasRejectMismatch;
}

// Test 9: Upload MIME bypass protection
function testUploadMimeProtection() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasMimeWhitelist = userRoutes.includes('mime') && (userRoutes.includes('whitelist') || userRoutes.includes('allowed'));
  const hasExtensionCheck = userRoutes.includes('extension') && (userRoutes.includes('allowed') || userRoutes.includes('whitelist'));
  const hasSecureFilename = userRoutes.includes('crypto.randomBytes') || userRoutes.includes('secureRandom') || userRoutes.includes('randomBytes');
  console.log('TEST 9: Upload MIME/extension protection');
  console.log(`  - MIME whitelist: ${hasMimeWhitelist}`);
  console.log(`  - Extension whitelist: ${hasExtensionCheck}`);
  console.log(`  - Secure random filenames: ${hasSecureFilename}`);
  return hasMimeWhitelist && hasExtensionCheck && hasSecureFilename;
}

// Test 10: Master password bypass removed
function testMasterPasswordRemoved() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasMasterPass = userRoutes.includes('NiyanshSuper@2026') || 
                        userRoutes.includes('admin123') || 
                        userRoutes.includes('Neeya232026');
  const hasAutoCreateAdmin = userRoutes.includes('auto-creation') || 
                             (userRoutes.includes('default admin') && userRoutes.includes('create'));
  console.log('TEST 10: Master password bypass removed');
  console.log(`  - Hardcoded master passwords found (should be false): ${hasMasterPass}`);
  console.log(`  - Auto-create default admin found (should be false): ${hasAutoCreateAdmin}`);
  return !hasMasterPass && !hasAutoCreateAdmin;
}

// Test 11: ERP sync secret strict env-only
function testERPSyncSecretStrict() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasStrictValidation = userRoutes.includes('validateSyncApiKey') || 
                              (userRoutes.includes('ERP_SYNC_SECRET') && 
                               (userRoutes.includes('503') || userRoutes.includes('403')));
  const hasHardcodedFallback = userRoutes.includes('NP_PROMPT_SECRET_KEY_2026');
  console.log('TEST 11: ERP sync secret strict env-only');
  console.log(`  - Strict validation (503/403 if missing): ${hasStrictValidation}`);
  console.log(`  - Hardcoded fallback found (should be false): ${hasHardcodedFallback}`);
  return hasStrictValidation && !hasHardcodedFallback;
}

// Test 12: Admin reset password crypto.randomBytes
function testAdminResetPasswordCrypto() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  const hasCryptoRandomBytes = userRoutes.includes('crypto.randomBytes(12).toString') || 
                               userRoutes.includes('base64url');
  const hasMathRandom = userRoutes.includes('Math.random()') && userRoutes.includes('reset');
  console.log('TEST 12: Admin reset password crypto.randomBytes');
  console.log(`  - crypto.randomBytes(12) found: ${hasCryptoRandomBytes}`);
  console.log(`  - Math.random() for reset (should be false): ${hasMathRandom}`);
  return hasCryptoRandomBytes && !hasMathRandom;
}

// Test 13: Anti-enumeration on verify-reset-code
function testAntiEnumeration() {
  const userRoutes = readFile('backend/routes/userRoutes.js');
  // Check verify-reset-code endpoint specifically for generic 400
  const verifyResetCodeSection = userRoutes.substring(
    userRoutes.indexOf("router.post('/verify-reset-code'"),
    userRoutes.indexOf("router.post('/reset-password'")
  );
  const hasGeneric400 = verifyResetCodeSection.includes('400') && 
                        verifyResetCodeSection.includes('Invalid or expired reset code');
  const has404Leak = verifyResetCodeSection.includes('404') && 
                     verifyResetCodeSection.includes('User not found');
  console.log('TEST 13: Anti-enumeration on verify-reset-code');
  console.log(`  - Generic 400 message: ${hasGeneric400}`);
  console.log(`  - 404 User not found leak (should be false): ${has404Leak}`);
  return hasGeneric400 && !has404Leak;
}

// Run all tests
async function runAllTests() {
  console.log('='.repeat(60));
  console.log('SECURITY HARDENING VERIFICATION');
  console.log('='.repeat(60));
  
  const tests = [
    { name: 'bcrypt cost 12', fn: testBcryptCost12 },
    { name: 'Plaintext fallback removed', fn: testPlaintextFallbackRemoved },
    { name: 'Password length 8-72', fn: testPasswordLengthValidation },
    { name: 'Crypto OTP generation', fn: testCryptoOTP },
    { name: 'Exponential backoff', fn: testExponentialBackoff },
    { name: 'Token bucket rate limiter', fn: testTokenBucket },
    { name: 'SQL identifier validation', fn: testSQLIdentifierValidation },
    { name: 'Google aud verification', fn: testGoogleAudVerification },
    { name: 'Upload MIME protection', fn: testUploadMimeProtection },
    { name: 'Master password removed', fn: testMasterPasswordRemoved },
    { name: 'ERP sync secret strict', fn: testERPSyncSecretStrict },
    { name: 'Admin reset crypto.randomBytes', fn: testAdminResetPasswordCrypto },
    { name: 'Anti-enumeration verify-reset-code', fn: testAntiEnumeration },
  ];
  
  let passed = 0;
  let failed = 0;
  
  for (const test of tests) {
    console.log('');
    try {
      const result = test.fn();
      if (result) {
        console.log(`✅ PASS: ${test.name}`);
        passed++;
      } else {
        console.log(`❌ FAIL: ${test.name}`);
        failed++;
      }
    } catch (e) {
      console.log(`❌ ERROR: ${test.name} - ${e.message}`);
      failed++;
    }
  }
  
  console.log('');
  console.log('='.repeat(60));
  console.log(`RESULTS: ${passed}/${tests.length} passed, ${failed} failed`);
  console.log('='.repeat(60));
  
  if (failed === 0) {
    console.log('\n🎉 ALL SECURITY HARDENING TESTS PASSED!');
    process.exit(0);
  } else {
    console.log('\n⚠️  SOME TESTS FAILED - REVIEW REQUIRED');
    process.exit(1);
  }
}

runAllTests();