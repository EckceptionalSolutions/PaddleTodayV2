import { describe, expect, it } from 'vitest';
import type { ShuttleVehicle, TripMember } from '@paddletoday/api-contract';
import { passengerCapacity, shuttlePlan } from './shuttle-plan';

const members: TripMember[] = ['Jo', 'Sam', 'Fran', 'Lee'].map(name => ({
  uid: name, name, role: 'participant', rsvp: name === 'Fran' ? 'maybe' : 'going',
}));
const van: ShuttleVehicle = { id: 'van', label: 'Van', seats: 1, passengers: ['Sam'], driverUid: 'Jo',
  meeting: '', time: '', parkedAt: '', note: '' };
const car = { ...van, id: 'car', passengers: [], driverUid: 'Fran' };
const plan = (uid: string) => shuttlePlan({ members, shuttle: [van, car] }, uid);
describe('shuttle assignments', () => {
  it('counts passenger seats separately from the driver and preserves current assignments', () => {
    expect(passengerCapacity('0', 0)).toBe(0);
    expect(passengerCapacity('20', 1)).toBe(20);
    for (const text of ['0', '1.5', '-1', '21', '', '1e1']) expect(passengerCapacity(text, 1)).toBeNull();
    expect(plan('Sam').seats(van)).toBe('Full');
    expect(plan('Sam').seats(car)).toBe('1 seat open');
    expect(plan('Sam').seats({ ...car, seats: 0 })).toBe('No passenger seats offered');
  });
  it('allows one ride, preserves a way out and flags attendance changes', () => {
    expect(plan('Jo').action(car)).toBeNull();
    expect(plan('Lee').action(van)).toBeNull();
    expect(plan('Lee').action(car)).toBe('Take a seat');
    expect(plan('Sam').action(van)).toBe('Leave seat');
    expect(plan('Sam').action(car)).toBe('Move my seat here');
    expect(plan('Jo').summary).toBe('No ride assigned · Lee\nRecheck attendance · Fran');
    const changed = shuttlePlan({ members: members.map(m => ({ ...m, rsvp: 'not-going' })), shuttle: [van, car] }, 'Sam');
    expect(changed.action(van)).toBe('Leave seat');
    expect(changed.action(car)).toBeNull();
    expect(shuttlePlan({ members: [], shuttle: [van] }, '').name('Jo')).toBe('Paddler');
  });
});
