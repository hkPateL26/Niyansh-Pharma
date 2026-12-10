const SERVER_MSG_RULES = [
  { re: /invalid\s+(email|password|credentials|username|otp|code|token)/i, key: 'errors.server.invalidCredentials', def: 'Invalid credentials or verification code.' },
  { re: /session\s+(expired|invalid|timeout)|token\s+(expired|missing|invalid)|unauthorized|not\s+authorized/i, key: 'errors.server.unauthorized', def: 'Session expired or unauthorized. Please sign in again.' },
  { re: /forbidden|permission\s+denied|access\s+denied/i, key: 'errors.server.forbidden', def: 'You do not have permission to perform this action.' },
  { re: /already\s+(exists|registered|in\s+use)|duplicate/i, key: 'errors.server.alreadyExists', def: 'This record already exists.' },
  { re: /not\s+found|does\s+not\s+exist/i, key: 'errors.server.notFound', def: 'Requested record was not found.' },
  { re: /insufficient\s+stock|out\s+of\s+stock/i, key: 'errors.server.insufficientStock', def: 'Insufficient stock available.' },
  { re: /network\s+error|failed\s+to\s+fetch|networkerror|load\s+failed|econnrefused|timeout/i, key: 'errors.server.network', def: 'Network error. Please check your connection and try again.' },
  { re: /too\s+many\s+requests|rate\s+limit/i, key: 'errors.server.rateLimit', def: 'Too many requests. Please wait a moment and try again.' },
  { re: /validation\s+failed|required\s+field|missing\s+required|invalid\s+input/i, key: 'errors.server.validation', def: 'Please check all required fields and try again.' },
  { re: /internal\s+server\s+error|server\s+error|something\s+went\s+wrong/i, key: 'errors.server.internal', def: 'Server error occurred. Please try again shortly.' },
];

/**
 * Translates common backend/network error messages in gu/hi while preserving
 * exact English messages in en mode. Falls back to `fallbackKey` when no
 * raw message is provided or when a generic failure needs localization.
 */
export function translateServerMessage(t, rawMessage, fallbackKey, fallbackDefault = 'Operation failed.', params) {
  const raw = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (raw) {
    for (const rule of SERVER_MSG_RULES) {
      if (rule.re.test(raw)) {
        const translated = t(rule.key, rule.def);
        return translated === rule.def ? raw : translated;
      }
    }
    return raw;
  }
  return fallbackKey ? t(fallbackKey, fallbackDefault, params) : fallbackDefault;
}
