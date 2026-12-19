import { createElement, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { markerLayer, orderMapKitChildren } from './mapkit-children';

const marker = (id: string, score = 0) => createElement('marker', { key: id, id, score });
const keys = (items: ReactElement[]) => items.map(item => String(item.key));
const ids = (items: ReactElement[]) => items.map(item => (item.props as { id: string }).id);

describe('MapKit child order', () => {
  it('passes drawing priority to MapKit without letting Fabric sort appends by zIndex', () => {
    for (const level of [1, 3, 7, 10, 999]) {
      expect(markerLayer('ios', level)).toEqual({ mapKitZIndex: level });
      expect(markerLayer('android', level)).toEqual({ zIndex: level });
    }
  });

  it('appends returning markers without moving surviving markers or reverting scores', () => {
    const all = ['a', 'b', 'c', 'd'].map(id => marker(id));
    const initial = orderMapKitChildren([], all);
    const away = orderMapKitChildren(keys(initial), [all[1], all[3], marker('e')]);
    const back = orderMapKitChildren(keys(away), [all[0], marker('b', 71), all[2], all[3]]);
    expect(ids(back)).toEqual(['b', 'd', 'a', 'c']);
    expect(back[0].props).toMatchObject({ score: 71 });
    expect(keys(back).slice(0, 2)).toEqual(keys(away).slice(0, 2));
  });

  it('keeps route pins, location and a late outline out of the middle of existing scores', () => {
    const scores = [marker('upstream'), marker('downstream')];
    const group = (pins: boolean, line: boolean) => [
      pins && marker('user'), [], pins && [marker('launch'), marker('landing')],
      line ? [marker('line')] : [], scores,
    ];
    const initial = orderMapKitChildren([], group(false, false));
    const selected = orderMapKitChildren(keys(initial), group(true, false));
    const loaded = orderMapKitChildren(keys(selected), group(true, true));
    expect(ids(loaded)).toEqual(['upstream', 'downstream', 'user', 'launch', 'landing', 'line']);
    expect(keys(orderMapKitChildren(keys(loaded), group(false, false)))).toEqual(keys(initial));
    expect(orderMapKitChildren(keys(loaded), [])).toEqual([]);
  });
});
