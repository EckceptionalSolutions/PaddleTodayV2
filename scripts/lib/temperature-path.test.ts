import { describe, expect, it } from 'vitest';
import { reviewMainstem } from './temperature-path.mjs';

const line = (id: number, a: number, b: number) => ({
  properties: { nhdplus_comid: id }, geometry: { type: 'LineString', coordinates: [[a, 0], [b, 0]] },
});
const shared = line(2, 0, 0.01);
const up = [shared, line(1, -0.01, 0)];
const down = [shared, line(3, 0.01, 0.02)];
const launch = [-0.005, 0];
const gauge = [0.005, 0];
const landing = [0.015, 0];

describe('reviewed temperature station mainstem', () => {
  it('counts the shared segment once and clips both access points inside the lines', () => {
    expect(reviewMainstem(up, down, launch, gauge, landing)).toEqual({
      flowlines: ['1', '2', '3'], meters: [0, 0, 0, 1112, 1112],
    });
  });
  it('rejects a gap, mismatched anchor, repeated line or sensor on another segment', () => {
    expect(() => reviewMainstem(up, [shared, line(3, 0.011, 0.02)], launch, gauge, landing)).toThrow();
    expect(() => reviewMainstem(up, [line(2, 0, 0.02)], launch, gauge, landing)).toThrow();
    expect(() => reviewMainstem(up, [...down, shared], launch, gauge, landing)).toThrow();
    expect(() => reviewMainstem(up, down, launch, [0.012, 0], landing)).toThrow();
  });
  it('does not infer authorization from a nearby or reversed trip', () => {
    expect(() => reviewMainstem(up, down, landing, gauge, launch)).toThrow();
    expect(() => reviewMainstem(up, down, [0.004, 0], gauge, landing)).toThrow();
    expect(() => reviewMainstem(up, down, launch, gauge, [0.004, 0])).toThrow();
    expect(() => reviewMainstem(up, down, launch, [0.005, 0.001], landing)).toThrow();
    expect(() => reviewMainstem(up, down, [0, 0.002], gauge, landing)).toThrow();
    expect(() => reviewMainstem(up, down, launch, [NaN, 0], landing)).toThrow();
  });
});
