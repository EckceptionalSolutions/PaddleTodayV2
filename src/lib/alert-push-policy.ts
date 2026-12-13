import { AlertNotSent } from './alert-delivery';

// Deliberately independent of email, area opt-in and receipt polling. A release
// boundary must come from the operator, never the evaluator's current clock.
export function pushPolicy() {
  const value = process.env.ALERT_PUSH_START_UTC;
  if (!value || value === 'hold') return { mode: 'hold' } as const;
  const start = Date.parse(value);
  if (!Number.isFinite(start) || (new Date(start).toISOString() !== value &&
      new Date(start).toISOString().replace('.000Z', 'Z') !== value)) return { mode: 'invalid' } as const;
  return { mode: 'armed', start } as const;
}

export function allowPush(generatedAt: string | undefined, now: Date) {
  const policy = pushPolicy();
  return policy.mode === 'armed' && now.getTime() >= policy.start &&
    !!generatedAt && Date.parse(generatedAt) > policy.start;
}

// Recheck at the provider boundary, including calls outside the evaluators.
export function requirePush(generatedAt: string | undefined, now: Date) {
  if (!allowPush(generatedAt, now)) throw new AlertNotSent('Push delivery held');
}
