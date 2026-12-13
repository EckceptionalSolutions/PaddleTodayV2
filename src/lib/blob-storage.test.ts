import { describe, expect, it, vi } from 'vitest';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  BlobPreconditionError,
  blobUrl,
  cleanBlobPath,
  mutateJson,
  parseContainerSas,
  putJsonBlob,
  withJsonStorageLock,
} from './blob-storage';
import { createJsonStorage, type JsonStorage } from './blob-storage';

describe('blob storage primitives', () => {
  it('checks a commit version without downloading another summary', async () => {
    const request = vi.fn(async () => new Response(null, { headers: { etag: '"v1"' } }));
    const storage = createJsonStorage({ localDirectory: 'unused', validate: () => true, label: 'test',
      containerSasUrl: 'https://example.invalid/container?sig=fake', fetchImplementation: request });
    expect(await storage.readEtag!('summary.json')).toBe('"v1"');
    expect(request).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method: 'HEAD' }));
    request.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await storage.readEtag!('summary.json')).toBeNull();
    request.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(storage.readEtag!('summary.json')).rejects.toThrow('verify blob version');
  });

  it('separates the signed query from the stable container URL', () => {
    expect(parseContainerSas('https://account.blob.core.windows.net/data/?sp=rw&sig=secret')).toEqual({
      base: 'https://account.blob.core.windows.net/data',
      query: '?sp=rw&sig=secret',
    });
  });

  it('supports safe fallback and strict configuration modes', () => {
    expect(parseContainerSas('not a URL')).toBeNull();
    expect(() => parseContainerSas('not a URL', { throwOnInvalid: true })).toThrow();
  });

  it('builds blob URLs and cleans configured prefixes consistently', () => {
    const container = parseContainerSas('https://example.com/container?sig=x')!;
    expect(blobUrl(container, '/routes/one.json')).toBe(
      'https://example.com/container/routes/one.json?sig=x'
    );
    expect(cleanBlobPath(' /route requests/2026! ')).toBe('route-requests/2026-');
  });

  it('writes formatted JSON with the required Azure headers', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    const container = parseContainerSas('https://example.com/container?sig=x')!;
    await putJsonBlob(container, 'items/one.json', { ok: true }, {
      fetchImplementation: fetchMock as typeof fetch,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/container/items/one.json?sig=x',
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'x-ms-blob-type': 'BlockBlob',
          'content-type': 'application/json; charset=utf-8',
        },
        body: '{\n  "ok": true\n}',
      }),
    );
  });

  it('retries transient blob request failures', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const container = parseContainerSas('https://example.com/container?sig=x')!;

    await putJsonBlob(container, 'items/one.json', { ok: true }, {
      fetchImplementation: fetchMock as typeof fetch,
      retries: 2,
      retryDelayMs: 1,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('provides one validated blob-backed JSON repository', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const storage = createJsonStorage({
      containerSasUrl: 'https://example.com/container?sig=x',
      localDirectory: '.unused',
      label: 'test',
      validate: (value) => Boolean(value && typeof value === 'object' && 'ok' in value),
      fetchImplementation: fetchMock as typeof fetch,
    });

    expect(storage.kind).toBe('blob');
    expect(await storage.readJson('one.json')).toEqual({ ok: true });
    await storage.writeJson('one.json', { ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('lists decoded JSON blob names through the same repository', async () => {
    const fetchMock = vi.fn(async () => new Response([
      '<EnumerationResults><Blobs>',
      '<Blob><Name>route-requests/one.json</Name></Blob>',
      '<Blob><Name>route-requests/two&amp;three.json</Name></Blob>',
      '<Blob><Name>route-requests/readme.txt</Name></Blob>',
      '</Blobs></EnumerationResults>',
    ].join('')));
    const storage = createJsonStorage({
      containerSasUrl: 'https://example.com/container?sig=x',
      localDirectory: '.unused',
      label: 'test',
      validate: () => true,
      fetchImplementation: fetchMock as typeof fetch,
    });

    await expect(storage.listJsonNames('route-requests/')).resolves.toEqual([
      'route-requests/one.json',
      'route-requests/two&three.json',
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/container?restype=container&comp=list&maxresults=5000&prefix=route-requests%2F&sig=x',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('supports bounded Azure blob-list pages with resumable markers', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('<EnumerationResults><Blobs><Blob><Name>logs/a.json</Name></Blob></Blobs><NextMarker>opaque&amp;cursor</NextMarker></EnumerationResults>'))
      .mockResolvedValueOnce(new Response('<EnumerationResults><Blobs><Blob><Name>logs/b.json</Name></Blob></Blobs><NextMarker></NextMarker></EnumerationResults>'));
    const storage = createJsonStorage({
      containerSasUrl: 'https://example.com/container?sig=x', localDirectory: '.unused',
      label: 'test', validate: () => true, fetchImplementation: fetchMock as typeof fetch,
    });
    const first = await storage.listJsonPage('logs/', null, 1);
    expect(first).toEqual({ names: ['logs/a.json'], nextCursor: 'opaque&cursor' });
    const second = await storage.listJsonPage('logs/', first.nextCursor, 1);
    expect(second).toEqual({ names: ['logs/b.json'], nextCursor: null });
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://example.com/container?restype=container&comp=list&maxresults=1&prefix=logs%2F&marker=opaque%26cursor&sig=x');
  });

  it('serializes same-process JSON mutations for one blob key', async () => {
    const order: string[] = [];
    await Promise.all([
      withJsonStorageLock('test:alerts.json', async () => {
        order.push('first-start');
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push('first-end');
      }),
      withJsonStorageLock('test:alerts.json', async () => {
        order.push('second-start');
        order.push('second-end');
      }),
    ]);

    expect(order).toEqual(['first-start', 'first-end', 'second-start', 'second-end']);
  });

  it('commits local JSON mutations with a content precondition', async () => {
    const blobName = 'counter.json';
    const localPath = resolve(process.cwd(), '.local/blob-storage-test', blobName);
    await rm(localPath, { force: true });
    const storage = createJsonStorage({
      localDirectory: '.local/blob-storage-test',
      label: 'test',
      validate: (value) => Boolean(value && typeof value === 'object' && 'count' in value),
    });
    try {
      const first = await mutateJson({
        storage,
        blobName,
        initial: { count: 0 },
        mutate: (value) => ({ count: value.count + 1 }),
      });
      const second = await mutateJson({
        storage,
        blobName,
        initial: { count: 0 },
        mutate: (value) => ({ count: value.count + 1 }),
      });

      expect(first.count).toBe(1);
      expect(second.count).toBe(2);
    } finally {
      await rm(localPath, { force: true });
    }
  });

  it('rereads the winning blob when concurrent creation returns BlobAlreadyExists', async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } }))
      .mockResolvedValueOnce(new Response(null, { status: 409, headers: { 'x-ms-error-code': 'BlobAlreadyExists' } }))
      .mockResolvedValueOnce(Response.json({ count: 10 }, { headers: { etag: '"winner"' } }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const storage = createJsonStorage({ localDirectory: 'unused', validate: () => true, label: 'test',
      containerSasUrl: 'https://example.invalid/container', fetchImplementation: request });
    const result = await mutateJson({ storage, blobName: 'counter.json', initial: { count: 0 },
      mutate: current => ({ count: current.count + 1 }) });
    expect(result).toEqual({ count: 11 });
    expect(request.mock.calls.map(([, init]) => init?.method)).toEqual(['GET', 'PUT', 'GET', 'PUT']);
    expect(new Headers(request.mock.calls[1][1]?.headers).get('if-none-match')).toBe('*');
    expect(new Headers(request.mock.calls[3][1]?.headers).get('if-match')).toBe('"winner"');
    expect(JSON.parse(String(request.mock.calls[3][1]?.body))).toEqual(result);
  });

  it.each([
    ['BlobAlreadyExists', { ifMatch: '"old"' }],
    ['BlobAlreadyExists', {}],
    ['ContainerBeingDeleted', { ifNoneMatch: '*' }],
    ['', { ifNoneMatch: '*' }],
  ] as const)('does not retry other 409 responses (%s, %j)', async (code, options) => {
    const request = vi.fn(async () => new Response(null, { status: 409,
      headers: code ? { 'x-ms-error-code': code } : undefined }));
    const storage = createJsonStorage({ localDirectory: 'unused', validate: () => true, label: 'test',
      containerSasUrl: 'https://example.invalid/container', fetchImplementation: request });
    await expect(storage.writeJson('counter.json', {}, options)).rejects.toThrow('HTTP 409');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('retries a conditional mutation after a concurrent writer wins', async () => {
    let current = { count: 0 };
    let etag = '"initial"';
    let conflictInjected = false;
    const storage: JsonStorage = {
      kind: 'local',
      listJsonNames: async () => [],
      listJsonPage: async () => ({ names: [], nextCursor: null }),
      readJson: async () => current,
      readJsonWithEtag: async () => ({ value: { ...current }, etag }),
      writeJson: async (_blobName, value, options = {}) => {
        if (!conflictInjected) {
          conflictInjected = true;
          current = { count: 10 };
          etag = '"external"';
          throw new BlobPreconditionError();
        }
        expect(options.ifMatch).toBe('"external"');
        current = value as { count: number };
        etag = '"committed"';
      },
    };

    await expect(mutateJson({
      storage,
      blobName: 'counter.json',
      initial: { count: 0 },
      mutate: (value) => ({ count: value.count + 1 }),
    })).resolves.toEqual({ count: 11 });
  });
});
