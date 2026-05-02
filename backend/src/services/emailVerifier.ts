import dns from 'dns/promises';
import net from 'net';

export type VerifyResult = 'valid' | 'invalid' | 'unknown';

export interface EmailVerifyReport {
  email: string;
  result: VerifyResult;
  reason: string;
}

// ── Layer 1: Syntax check ────────────────────────────────────────────────────
function checkSyntax(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// ── Layer 2: MX record check ─────────────────────────────────────────────────
async function checkMx(domain: string): Promise<string | null> {
  try {
    const records = await dns.resolveMx(domain);
    if (!records || records.length === 0) return null;
    // Return the highest-priority (lowest number) MX host
    records.sort((a, b) => a.priority - b.priority);
    return records[0].exchange;
  } catch {
    return null;
  }
}

// ── Layer 3: SMTP RCPT TO probe ──────────────────────────────────────────────
function smtpProbe(
  email: string,
  mxHost: string
): Promise<VerifyResult> {
  return new Promise((resolve) => {
    const TIMEOUT_MS = 8000;
    let resolved = false;
    const lines: string[] = [];

    const done = (result: VerifyResult) => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(result);
      }
    };

    const socket = net.createConnection({ host: mxHost, port: 25 });
    socket.setTimeout(TIMEOUT_MS);

    socket.on('timeout', () => done('unknown'));
    socket.on('error', () => done('unknown'));

    let step = 0;

    socket.on('data', (buf) => {
      const text = buf.toString();
      lines.push(text);

      if (step === 0 && text.startsWith('220')) {
        // Server greeting received
        socket.write(`EHLO mailverifier.local\r\n`);
        step = 1;
      } else if (step === 1 && (text.includes('250') || text.includes('220'))) {
        socket.write(`MAIL FROM:<verify@mailverifier.local>\r\n`);
        step = 2;
      } else if (step === 2 && text.startsWith('250')) {
        socket.write(`RCPT TO:<${email}>\r\n`);
        step = 3;
      } else if (step === 3) {
        const code = parseInt(text.substring(0, 3), 10);
        if (code === 250 || code === 251) {
          done('valid');
        } else if (code >= 550 && code <= 559) {
          // Many servers return 550 for IP reputation or sender domain issues.
          // Only mark as strictly invalid if the server says the user doesn't exist.
          const lowerText = text.toLowerCase();
          if (lowerText.includes('exist') || lowerText.includes('unknown') || lowerText.includes('not found') || lowerText.includes('invalid user') || lowerText.includes('recipient rejected')) {
            done('invalid');
          } else {
            done('unknown');
          }
        } else if ([421, 450, 503].includes(code)) {
          done('unknown');
        } else {
          done('unknown');
        }
        socket.write(`QUIT\r\n`);
      }
    });
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Verify a single email address using 3-layer checks:
 * 1. Syntax  →  2. MX record  →  3. SMTP RCPT probe
 */
export async function verifyEmail(email: string): Promise<EmailVerifyReport> {
  // Layer 1
  if (!checkSyntax(email)) {
    return { email, result: 'invalid', reason: 'Invalid email syntax' };
  }

  const domain = email.split('@')[1].toLowerCase();

  // Layer 2
  const mxHost = await checkMx(domain);
  if (!mxHost) {
    return { email, result: 'invalid', reason: `No MX records found for domain: ${domain}` };
  }

  // Layer 3
  try {
    const result = await smtpProbe(email, mxHost);
    const reasons: Record<VerifyResult, string> = {
      valid: 'SMTP server accepted the address',
      invalid: 'SMTP server rejected the address (user does not exist)',
      unknown: 'SMTP probe inconclusive (server blocked probe or timed out)',
    };
    return { email, result, reason: reasons[result] };
  } catch {
    return { email, result: 'unknown', reason: 'SMTP probe failed unexpectedly' };
  }
}

/**
 * Verify multiple emails with concurrency control (max 5 at a time).
 */
export async function verifyEmailsBatch(
  emails: string[],
  onProgress?: (done: number, total: number) => void
): Promise<EmailVerifyReport[]> {
  const results: EmailVerifyReport[] = [];
  const CONCURRENCY = 5;
  let idx = 0;

  while (idx < emails.length) {
    const batch = emails.slice(idx, idx + CONCURRENCY);
    const batchResults = await Promise.all(batch.map((e) => verifyEmail(e)));
    results.push(...batchResults);
    idx += CONCURRENCY;
    if (onProgress) onProgress(Math.min(idx, emails.length), emails.length);
  }

  return results;
}

/** Map numeric DB verified value to VerifyResult string */
export function dbVerifiedToResult(v: number): VerifyResult | 'unchecked' {
  if (v === 1) return 'valid';
  if (v === 2) return 'invalid';
  if (v === 3) return 'unknown';
  return 'unchecked';
}

/** Map VerifyResult to DB numeric value */
export function resultToDbVerified(r: VerifyResult): number {
  if (r === 'valid') return 1;
  if (r === 'invalid') return 2;
  return 3;
}
