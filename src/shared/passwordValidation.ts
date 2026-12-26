export const MIN_PASSWORD_LENGTH_CHEMIST = 8;
export const MIN_PASSWORD_LENGTH_ADMIN = 12;
export const MAX_PASSWORD_BYTES = 72;

export const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=[\]{}|;':",.<>?/]/;

export const IOS_PASSWORD_RULES =
  'minlength: 8; required: lower; required: upper; required: digit; required: [-!@#$%^&*()_+];';

export function getUtf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).length;
  }
  return unescape(encodeURIComponent(value)).length;
}

export interface PasswordRuleItem {
  key: 'minLength' | 'upper' | 'lower' | 'digit' | 'special' | 'maxBytes';
  label: string;
  met: boolean;
}

export interface PasswordValidationResult {
  valid: boolean;
  message: string;
  rules: PasswordRuleItem[];
}

export function getPasswordRules(password: string, isAdmin = false): PasswordRuleItem[] {
  const pwd = typeof password === 'string' ? password : '';
  const minLen = isAdmin ? MIN_PASSWORD_LENGTH_ADMIN : MIN_PASSWORD_LENGTH_CHEMIST;
  return [
    {
      key: 'minLength',
      label: `At least ${minLen} characters`,
      met: pwd.length >= minLen,
    },
    {
      key: 'upper',
      label: 'One uppercase letter (A–Z)',
      met: /[A-Z]/.test(pwd),
    },
    {
      key: 'lower',
      label: 'One lowercase letter (a–z)',
      met: /[a-z]/.test(pwd),
    },
    {
      key: 'digit',
      label: 'One number (0–9)',
      met: /[0-9]/.test(pwd),
    },
    {
      key: 'special',
      label: 'One special character (!@#$%...)',
      met: SPECIAL_CHAR_REGEX.test(pwd),
    },
  ];
}

export function validatePassword(password: string, isAdmin = false): PasswordValidationResult {
  const pwd = typeof password === 'string' ? password : '';
  const minLen = isAdmin ? MIN_PASSWORD_LENGTH_ADMIN : MIN_PASSWORD_LENGTH_CHEMIST;
  const rules = getPasswordRules(pwd, isAdmin);

  if (!pwd) {
    return { valid: false, message: 'Password is required.', rules };
  }
  if (pwd.length < minLen) {
    return {
      valid: false,
      message: `Password must be at least ${minLen} characters.`,
      rules,
    };
  }
  if (getUtf8ByteLength(pwd) > MAX_PASSWORD_BYTES) {
    return {
      valid: false,
      message: `Password exceeds maximum allowed length (${MAX_PASSWORD_BYTES} bytes).`,
      rules,
    };
  }
  if (!/[A-Z]/.test(pwd)) {
    return { valid: false, message: 'Include at least one uppercase letter (A-Z).', rules };
  }
  if (!/[a-z]/.test(pwd)) {
    return { valid: false, message: 'Include at least one lowercase letter (a-z).', rules };
  }
  if (!/[0-9]/.test(pwd)) {
    return { valid: false, message: 'Include at least one number (0-9).', rules };
  }
  if (!SPECIAL_CHAR_REGEX.test(pwd)) {
    return {
      valid: false,
      message: 'Include at least one special character (!@#$%^&*...).',
      rules,
    };
  }
  return { valid: true, message: '', rules };
}
