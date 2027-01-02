import { expect, it } from 'vitest';
import { boardTextSize } from './board-text-size';

it('remeasures text and line boxes when Android font scale changes in either direction', () => {
  const warning = { fontSize: 16, lineHeight: 20 };
  for (const scale of [1, 1.3, 2, 0.85, 1]) {
    expect(boardTextSize(warning, scale)).toEqual({ fontSize: 16 * scale, lineHeight: 20 * scale });
    expect(boardTextSize({ fontSize: 14 }, scale)).toEqual({ fontSize: 14 * scale });
  }
});
