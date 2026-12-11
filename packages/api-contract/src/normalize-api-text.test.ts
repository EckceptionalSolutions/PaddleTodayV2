import { expect, it } from 'vitest';
import { normalizeApiText } from './normalize-api-text';

it.each([
  [null, ''],
  [undefined, ''],
  [' Clear  water ', 'Clear water'],
  ['Wind Â· â€¢ rain', 'Wind - rain'],
  ['Cold Â°Fâ€¦', 'Cold °F...'],
  ['Wait… � clear', 'Wait... - clear'],
])('normalizes API display text %j', (input, expected) => {
  expect(normalizeApiText(input)).toBe(expected);
});
