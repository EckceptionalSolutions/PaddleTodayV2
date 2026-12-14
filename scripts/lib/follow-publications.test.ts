import { mkdtemp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { followPublications } from './follow-publications';

async function directory() {
  const dir = await mkdtemp(join(tmpdir(), 'pt-observe-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

it('coalesces file changes during an active scan and shuts down without a second owner', async () => {
  const dir = await directory();
  const producer = join(dir, 'producer');
  await mkdir(producer);
  const controller = new AbortController();
  let calls = 0, active = false;
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    await followPublications(dir, Date.now() + 60_000, controller.signal, async () => {
      expect(active).toBe(false);
      active = true;
      if (++calls === 1) {
        await writeFile(join(producer, 'pending'), '{}');
        await rename(join(producer, 'pending'), join(producer, 'confirmed.json'));
        await new Promise(resolve => setTimeout(resolve, 20));
      } else controller.abort();
      active = false;
    });
    expect(calls).toBe(2);
  } finally { clearTimeout(timer); }
});

it('rescans after a missed event even if the producer directory was absent at startup', async () => {
  const dir = await directory();
  const controller = new AbortController();
  let calls = 0;
  await followPublications(dir, Date.now() + 2500, controller.signal, async () => {
    if (++calls === 2) controller.abort();
  }, 10);
  expect(calls).toBe(2);
});

it('runs one final recovery pass when restarted beyond the window', async () => {
  const dir = await directory();
  let calls = 0;
  await followPublications(dir, Date.now() - 1, new AbortController().signal, async () => { calls++; });
  expect(calls).toBe(1);
});
