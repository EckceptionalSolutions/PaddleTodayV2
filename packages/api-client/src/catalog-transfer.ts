import { catalogBlockSize, maxCatalogBlocks, type MobileRouteCatalogResponse as Catalog } from '@paddletoday/api-contract';

type Patch = Omit<Catalog, 'rivers'> & { blocksV1: (Catalog['rivers'] | null)[] };

function validHashes(hashes: unknown, count: number): hashes is string[] {
  return Array.isArray(hashes) && hashes.length === count && count <= maxCatalogBlocks &&
    hashes.every(hash => typeof hash === 'string' && /^[a-f0-9]{24}$/.test(hash));
}

export function catalogBlockRequest(previous?: Catalog) {
  if (!previous || !Array.isArray(previous.rivers) ||
      !validHashes(previous.blockHashesV1, Math.ceil(previous.rivers.length / catalogBlockSize))) return 'v1';
  return ['v1', ...previous.blockHashesV1].join('.');
}

// An absent block is reusable only at its original index with the same hash.
// Always use the new envelope, including group counts and total/returned sizes.
export function restoreCatalog(body: Catalog | Patch, previous?: Catalog): Catalog | undefined {
  if (!('blocksV1' in body)) return Array.isArray(body.rivers) ? body : undefined;
  const { blocksV1, ...metadata } = body;
  const length = metadata.scope?.returnedRoutes;
  const count = Math.ceil(length / catalogBlockSize);
  if (!previous || !Number.isSafeInteger(length) || length <= 0 ||
      !validHashes(metadata.blockHashesV1, count) || !Array.isArray(blocksV1) || blocksV1.length !== count) return;
  const rivers: Catalog['rivers'] = [];
  for (let i = 0; i < count; i++) {
    const start = i * catalogBlockSize;
    let block = blocksV1[i];
    if (block === null) {
      if (previous.blockHashesV1?.[i] !== metadata.blockHashesV1[i]) return;
      block = previous.rivers.slice(start, start + catalogBlockSize);
    }
    if (!Array.isArray(block) || block.length !== Math.min(length - start, catalogBlockSize)) return;
    rivers.push(...block);
  }
  if (rivers.some(row => !row?.slug) || new Set(rivers.map(row => row.slug)).size !== length) return;
  return { ...metadata, rivers };
}
