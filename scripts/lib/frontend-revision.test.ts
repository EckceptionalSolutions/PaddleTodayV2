import { expect, it, vi } from 'vitest';
import { verifyFrontendRevision } from './frontend-revision.mjs';

const pinned = 'a'.repeat(40);
const previous = 'b'.repeat(40);
const marker = (sourceRevision: string) => Response.json({ format: 'PaddleTodayFrontendRelease', sourceRevision });
const sleep = async () => {};

it('requires consecutive fresh reads after an older edge response', async () => {
  const sequence = [pinned, previous, pinned, pinned];
  const observed: string[] = [];
  const get = vi.fn(async () => marker(sequence.shift()!));
  expect(await verifyFrontendRevision(get, pinned, observed, sleep)).toBe(pinned);
  expect(observed).toEqual([pinned, previous, pinned, pinned]);
  expect(get).toHaveBeenCalledWith('/.well-known/paddletoday-frontend-release.json', 200, expect.objectContaining({ cache: 'no-store' }));
});

it('fails closed even if the last read alone matches', async () => {
  const reads: string[] = [];
  await expect(verifyFrontendRevision(async () => marker(reads.length % 2 ? pinned : previous), pinned, reads, sleep))
    .rejects.toThrow('did not stabilize');
  expect(reads).toHaveLength(8);
});

it('does not retry malformed releases or suppress failed checks', async () => {
  for (const read of [async () => Response.json({}), async () => marker('bad'), async () => { throw Error('invalid response'); }]) {
    const get = vi.fn(read);
    await expect(verifyFrontendRevision(get, pinned, [], sleep)).rejects.toThrow();
    expect(get).toHaveBeenCalledTimes(1);
  }
});
