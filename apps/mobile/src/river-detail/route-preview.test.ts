import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { cachedRoutePreview } from './route-preview';

const families = ['board', 'explore'];
const preview = { name: 'River', reach: 'A to B', state: 'State', distanceLabel: '3 mi', estimatedPaddleTime: '2 hr' };
function board(slug: string, name = preview.name) {
  return { rivers: [{ river: { ...preview, slug, name, putIn: { name: 'Do not show' } }, score: 95 }] };
}

it('uses the newest exact public route across scopes and omits decisions, alerts and access', () => {
  const client = new QueryClient();
  client.setQueryData(['board', 'nearby'], board('a', 'Old'), { updatedAt: 1 });
  client.setQueryData(['explore', 'search'], board('a'), { updatedAt: 2 });
  client.setQueryData(['board', 'saved'], board('b'), { updatedAt: 3 });
  client.setQueryData(['private'], board('a', 'Private'), { updatedAt: 4 });
  expect(cachedRoutePreview(client, 'a', families)).toEqual(preview);
  expect(cachedRoutePreview(client, 'c', families)).toBeUndefined();
  expect(client.getQueryCache().getAll()).toHaveLength(4);
});

it('skips invalidated and incomplete entries without creating detail data', async () => {
  const client = new QueryClient();
  client.setQueryData(['board'], board('a'));
  await client.invalidateQueries({ queryKey: ['board'] });
  client.setQueryData(['explore'], { rivers: [null, { river: { slug: 'a', name: 'Partial' } }] });
  expect(cachedRoutePreview(client, 'a', families)).toBeUndefined();
});
