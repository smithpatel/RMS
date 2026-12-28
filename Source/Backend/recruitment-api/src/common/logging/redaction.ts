/**
 * Log redaction.
 *
 * The rule is simple and absolute: tokens, passwords, OTPs, raw interview links
 * and salary figures never reach a log sink. Anything matching a sensitive key
 * is replaced before serialisation rather than filtered at the sink, so an
 * accidental `logger.info({ body })` cannot leak.
 */

/** Keys whose value is replaced outright, matched case-insensitively. */
export const REDACTED_KEYS = [
  'password',
  'newpassword',
  'currentpassword',
  'confirmpassword',
  'passwordhash',
  'secret',
  'clientsecret',
  'apikey',
  'apisecret',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'bearer',
  'authorization',
  'cookie',
  'setcookie',
  'otp',
  'code',
  'verificationcode',
  'confirmationcode',
  'sessiontoken',
  'interviewtoken',
  'interviewurl',
  'tokenhash',
  'signature',
  'stripesignature',
  'privatekey',
  'creditcard',
  'cardnumber',
  'cvv',
  // Compensation
  'salary',
  'minsalary',
  'maxsalary',
  'currentctc',
  'expectedctc',
  'offeredctc',
  'annualctc',
  'recommendedsalary',
  'fixedcomponent',
  'variablecomponent',
  'joiningbonus',
  'salarybreakdown',
  // Assessment answer keys
  'correctoptionlabels',
  'correctanswer',
  'modelanswer',
  'answerkey',
] as const;

const REDACTED_KEY_SET = new Set<string>(REDACTED_KEYS);

export const REDACTION_PLACEHOLDER = '[redacted]';

/** Paths handed to pino's own redactor for the hot path. */
export const PINO_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.headers["stripe-signature"]',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.token',
  'req.body.code',
  '*.password',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.idToken',
  '*.interviewUrl',
  '*.currentCtc',
  '*.expectedCtc',
  '*.annualCtc',
  '*.minSalary',
  '*.maxSalary',
  '*.correctOptionLabels',
  '*.modelAnswer',
];

function isSensitiveKey(key: string): boolean {
  return REDACTED_KEY_SET.has(key.toLowerCase().replace(/[-_\s]/g, ''));
}

/** Collapses a long opaque string so the log keeps shape without the secret. */
function maskValue(value: unknown): string {
  if (typeof value !== 'string') return REDACTION_PLACEHOLDER;
  if (value.length <= 8) return REDACTION_PLACEHOLDER;
  return `${REDACTION_PLACEHOLDER}(len=${value.length})`;
}

/**
 * Deep-redacts a structure before it is logged or written to an audit row.
 * Cycles are tolerated; depth is bounded so a hostile payload cannot blow the
 * stack inside the logger.
 */
export function redact<T>(input: T, maxDepth = 8): T {
  const seen = new WeakSet<object>();

  const walk = (value: unknown, depth: number): unknown => {
    if (value === null || value === undefined) return value;
    if (depth > maxDepth) return '[truncated]';

    if (Array.isArray(value)) {
      return value.map((item) => walk(item, depth + 1));
    }

    if (value instanceof Date) return value.toISOString();
    if (typeof value !== 'object') return value;

    const object = value as Record<string, unknown>;
    if (seen.has(object)) return '[circular]';
    seen.add(object);

    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(object)) {
      output[key] = isSensitiveKey(key) ? maskValue(item) : walk(item, depth + 1);
    }
    return output;
  };

  return walk(input, 0) as T;
}

/**
 * Removes the query string and any path segment that looks like a token, so
 * request URLs are safe to log. Interview links carry their token in the path.
 */
export function sanitiseUrl(url: string): string {
  const withoutQuery = url.split('?')[0] ?? url;
  return withoutQuery.replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, '/[token]');
}
