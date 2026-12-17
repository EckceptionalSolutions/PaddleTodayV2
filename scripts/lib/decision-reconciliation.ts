import { mobileDecisionEvents, webDecisionEvents } from '../../packages/api-contract/src/decision-events';
import { adoptionFromWeekly } from './adoption-metrics';
import { decisionLabels, observedCount } from './decision-metrics';

const supported = {
  mobile: new Set<string>(mobileDecisionEvents),
  web: new Set<string>([...webDecisionEvents, 'Open route directions']),
};

function fields(value: unknown, names: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== names.length || !names.every(name => Object.hasOwn(value, name))) {
    throw Error('Expected aggregate fields only.');
  }
}

type Platform = keyof typeof supported;
type Result = 'matched' | 'different' | 'unknown' | 'manual' | 'unexpected';
type Comparison = { platform: Platform; event: string; expected: number | null; reported: number | null; result: Result };

// The counts file contains independent observations. It never repairs or replaces
// the weekly source, including when a human has read a manual dashboard.
export function reconcileDecisions(weekly: unknown, input: unknown) {
  fields(input, ['mode', 'startDate', 'endDate', 'timezone', 'rows']);
  const { mode, startDate, endDate, timezone, rows } = input;
  if ((mode !== 'controlled' && mode !== 'dashboard') || !Array.isArray(rows) || !rows.length) {
    throw Error('Choose controlled or dashboard and include observed counts.');
  }
  const rawPeriod = (weekly as { period?: { timezone?: unknown } } | null)?.period;
  if (typeof rawPeriod?.timezone !== 'string') throw Error('The report must declare its timezone.');
  const { sources, period } = adoptionFromWeekly(weekly);
  if (startDate !== period.startDate || endDate !== period.endDate || timezone !== period.timezone ||
      typeof timezone !== 'string' || !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(timezone) ||
      new Date(period.startDate).getUTCDay() !== 0 ||
      Date.parse(period.endDate) - Date.parse(period.startDate) !== 6 * 86_400_000) {
    throw Error('Counts must cover the same complete reporting week and timezone.');
  }
  new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  const comparisons: Comparison[] = [];
  const seen = { mobile: new Set<string>(), web: new Set<string>() };
  for (const row of rows) {
    fields(row, ['platform', 'event', 'count']);
    const { platform, event } = row;
    const expected = observedCount(row.count);
    if ((platform !== 'mobile' && platform !== 'web') || typeof event !== 'string' ||
        !supported[platform].has(event) || expected === null || seen[platform].has(event)) {
      throw Error('Each supported platform event needs one explicit nonnegative integer.');
    }
    seen[platform].add(event);
    const source = sources[platform];
    const reported = source.eventCounts[event] ?? null;
    const result = reported === null
      ? mode === 'dashboard' && source.status === 'manual' ? 'manual' : 'unknown'
      : reported === expected ? 'matched' : 'different';
    comparisons.push({ platform, event, expected, reported, result });
  }
  // A controlled source is isolated. A positive outcome outside the scripted
  // sequence needs investigation. A dashboard review can select specific rows.
  if (mode === 'controlled') {
    for (const platform of ['mobile', 'web'] as const) {
      if (!seen[platform].size) continue;
      for (const [event, reported] of Object.entries(sources[platform].eventCounts)) {
        if (reported > 0 && supported[platform].has(event) && !seen[platform].has(event)) {
          comparisons.push({ platform, event, expected: null, reported, result: 'unexpected' });
        }
      }
    }
  }
  const matched = comparisons.filter(row => row.result === 'matched').length;
  return { mode, startDate, endDate, timezone, comparisons, matched, allMatched: matched === comparisons.length };
}

export function renderReconciliation(report: ReturnType<typeof reconcileDecisions>) {
  const count = report.comparisons.length;
  return [
    report.mode === 'controlled' ? '# Controlled decision check' : '# Decision dashboard review',
    '', report.startDate + ' through ' + report.endDate + ' (' + report.timezone + ')', '',
    '**' + report.matched + ' of ' + count + ' comparisons matched.**',
    'A dash means no observed count. Manual counts are independent dashboard readings and remain unverified.',
    'Only the listed comparisons are assessed. Counts can overlap and cannot establish unique paddlers or a conversion rate.',
    '', '| Platform | Outcome | Independent | Weekly | Result |', '|---|---|---:|---:|---|',
    ...report.comparisons.map(({ platform, event, expected, reported, result }) => {
      const label = event === 'Open route directions' ? 'Directions link clicked' : decisionLabels[event as keyof typeof decisionLabels];
      return '| ' + [platform, label, expected ?? '—', reported ?? '—', result].join(' | ') + ' |';
    }), '',
  ].join('\n');
}
