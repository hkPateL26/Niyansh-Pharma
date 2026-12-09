const crypto = require('crypto');

let fallbackSecret = null;

/**
 * Returns the JWT signing secret from environment variables.
 * Never falls back to a static guessable string in source code.
 */
function getJwtSecret() {
  const envSecret = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';
  if (envSecret) {
    return envSecret;
  }

  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(48).toString('hex');
    console.error(
      '[SECURITY WARNING] JWT_SECRET is not set in environment variables. Generated an ephemeral per-process secret.'
    );
  }
  return fallbackSecret;
}

module.exports = { getJwtSecret };
