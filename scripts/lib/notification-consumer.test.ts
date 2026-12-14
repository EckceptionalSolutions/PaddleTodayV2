import { describe, expect, it, vi } from 'vitest';
import { producerKey } from '../../src/lib/alert-producer-inventory';
import type { LocalReader } from '../../src/lib/alert-publication';
import { publicationConsumer } from './notification-consumer';

const start = Date.UTC(2026, 11, 13, 13);
const first = start + 420_000, second = first + 1_800_000;
const row = (generated: number) => ({ generated, summaryHash: 'a'.repeat(64), activeRecipients: null,
  writeStarted: generated + 1, published: generated + 2 });
function source() {
  const files = new Map<string, unknown>();
  const reader: LocalReader = { kind: 'local', async readJson<T>(key: string) { return files.get(key) as T ?? null; } };
  const put = (slot: number, commits: unknown[], pending: unknown[] = []) => files.set(producerKey(slot), { slot, commits, pending });
  return { files, reader, put };
}

describe('ordered publication scans', () => {
  it('orders by generation across slots, includes manual commits and never overlaps work', async () => {
    const { reader, put } = source();
    const late = row(second + 30);
    put(first, [late, { ...row(first), manualStartedAt: first }]);
    put(second, [row(second)]);
    let active = false;
    const order: number[] = [];
    const scan = publicationConsumer(reader, start, 1, async (slot, generated, pinned) => {
      expect(active).toBe(false);
      active = true;
      order.push(generated);
      await Promise.resolve();
      if (generated === first) {
        put(first, [late]);
        expect(await pinned.readJson(producerKey(first))).toMatchObject({ commits: expect.arrayContaining([expect.objectContaining({ generated })]) });
        put(first, [late, { ...row(first), manualStartedAt: first }]);
      }
      active = false;
      return 'timely';
    });
    expect(await scan(second + 40)).toMatchObject({ timely: 3, attempted: 3, invalid: 0 });
    expect(order).toEqual([first, second, second + 30]);
    expect(await scan(second + 50)).toMatchObject({ timely: 3, attempted: 0 });
  });

  it('retries missing evidence without blocking another decision or repeating a completed one', async () => {
    const { reader, put } = source();
    put(first, [row(first), row(first + 500)]);
    const observe = vi.fn().mockRejectedValueOnce(new Error('private recipient'))
      .mockResolvedValueOnce('timely').mockResolvedValueOnce('late');
    const scan = publicationConsumer(reader, start, 1, observe);
    const initial = await scan(first + 600);
    expect(initial).toMatchObject({ timely: 1, unresolved: 1, overdue: 0 });
    expect(JSON.stringify(initial)).not.toContain('private');
    expect(await scan(first + 601_000)).toMatchObject({ late: 1, timely: 1, unresolved: 0 });
    expect(await scan(first + 602_000)).toMatchObject({ attempted: 0, late: 1 });
    expect(observe).toHaveBeenCalledTimes(3);
  });

  it('blocks ambiguous identities, modified commits and disappearing entries', async () => {
    const { reader, put } = source();
    const observe = vi.fn().mockResolvedValue('timely');
    const scan = publicationConsumer(reader, start, 1, observe);
    put(first, [row(second)]);
    put(second, [row(second)]);
    expect(await scan(second + 30)).toMatchObject({ invalid: 1, attempted: 0 });
    put(first, [row(first)]);
    expect(await scan(second + 30)).toMatchObject({ timely: 2 });
    put(first, [{ ...row(first), summaryHash: 'b'.repeat(64) }]);
    put(second, []);
    expect((await scan(second + 35)).invalid).toBeGreaterThanOrEqual(2);
    expect(observe).toHaveBeenCalledTimes(2);
  });

  it('reports a lost signal, a pending attempt and a malformed slot without granting credit', async () => {
    const { reader, put, files } = source();
    const observe = vi.fn().mockResolvedValue('unverified');
    const scan = publicationConsumer(reader, start, 1, observe);
    expect(await scan(second)).toMatchObject({ missing: 1, timely: 0 });
    files.set(producerKey(second), { slot: second, commits: [], closedAt: second });
    put(first, [], [row(first)]);
    expect(await scan(second + 30)).toMatchObject({ invalid: 1, pending: 1, attempted: 0 });
    put(first, [row(first)]);
    put(second, [row(second + 100)]);
    expect(await scan(second + 40)).toMatchObject({ invalid: 1, overdue: 1, attempted: 1 });
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it('never authorizes a commit also pending under another slot', async () => {
    const { reader, put } = source();
    const observe = vi.fn().mockResolvedValue('timely');
    const scan = publicationConsumer(reader, start, 1, observe);
    put(first, [], [row(second)]);
    put(second, [row(second)]);
    expect(await scan(second + 10)).toMatchObject({ attempted: 0, invalid: 1, pending: 1 });
    expect(observe).not.toHaveBeenCalled();
  });

  it('backs off old failures while still checking a fresh publication immediately', async () => {
    const { reader, put } = source();
    const observe = vi.fn().mockResolvedValueOnce('unverified').mockResolvedValue('timely');
    const scan = publicationConsumer(reader, start, 1, observe);
    put(first, [row(first)]);
    expect(await scan(second)).toMatchObject({ overdue: 1, unresolved: 1 });
    put(second, [row(second)]);
    expect(await scan(second + 50)).toMatchObject({ timely: 1, attempted: 1, overdue: 1 });
    expect(await scan(second + 300_001)).toMatchObject({ timely: 2, attempted: 1, overdue: 0 });
  });

  it('bounds the window and refuses remote sources', () => {
    const { reader } = source();
    for (const hours of [0, 169, 1.5, NaN]) expect(() => publicationConsumer(reader, start, hours, vi.fn())).toThrow();
    expect(() => publicationConsumer(reader, first, 1, vi.fn())).toThrow();
    expect(() => publicationConsumer({ ...reader, kind: 'blob' }, start, 1, vi.fn())).toThrow();
  });
});
