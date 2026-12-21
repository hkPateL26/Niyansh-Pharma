/**
 * Lightweight in-memory Token Bucket rate limiter.
 * Burst-friendly, suitable for single-instance or sticky-session deployments.
 * For multi-instance, replace with Redis-backed store.
 */

const crypto = require('crypto');

class TokenBucket {
  constructor(capacity, refillPerSecond) {
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.buckets = new Map(); // key -> { tokens, lastRefill }
    this.cleanupInterval = setInterval(() => this._cleanup(), 60000);
    this.cleanupInterval.unref();
  }

  _cleanup() {
    const now = Date.now();
    for (const [key, bucket] of this.buckets.entries()) {
      // Remove buckets inactive for > 5 minutes
      if (now - bucket.lastRefill > 300000) {
        this.buckets.delete(key);
      }
    }
  }

  consume(key, tokens = 1) {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = { tokens: this.capacity, lastRefill: now };
      this.buckets.set(key, bucket);
    }

    // Refill tokens based on elapsed time
    const elapsedSeconds = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedSeconds * this.refillPerSecond);
    bucket.lastRefill = now;

    if (bucket.tokens >= tokens) {
      bucket.tokens -= tokens;
      return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfter: 0 };
    }

    // Calculate seconds until next token available
    const deficit = tokens - bucket.tokens;
    const retryAfter = Math.ceil(deficit / this.refillPerSecond);
    return { allowed: false, remaining: 0, retryAfter };
  }

  reset(key) {
    this.buckets.delete(key);
  }

  getState(key) {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket) return { tokens: this.capacity, lastRefill: now };
    const elapsedSeconds = (now - bucket.lastRefill) / 1000;
    const tokens = Math.min(this.capacity, bucket.tokens + elapsedSeconds * this.refillPerSecond);
    return { tokens, lastRefill: bucket.lastRefill };
  }
}

function tokenBucketMiddleware({ capacity = 30, refillPerSecond = 2, keyFn = (req) => req.ip, skip = null }) {
  const bucket = new TokenBucket(capacity, refillPerSecond);

  return (req, res, next) => {
    if (typeof skip === 'function' && skip(req)) {
      return next();
    }
    const key = keyFn(req);
    const result = bucket.consume(key);

    // Standard rate limit headers
    res.set({
      'X-RateLimit-Limit': capacity,
      'X-RateLimit-Remaining': result.remaining,
      'X-RateLimit-Reset': Math.ceil(Date.now() / 1000 + result.retryAfter),
    });

    if (!result.allowed) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please slow down.',
        retryAfterSeconds: result.retryAfter,
      });
    }

    next();
  };
}

module.exports = { TokenBucket, tokenBucketMiddleware };